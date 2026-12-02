import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  Vibration,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, fonts, mono, radius, useColors } from '../theme';
import { Button, Header, Label, Panel, RoundButton, useTopPad } from '../components/Panel';
import DigitalTimer from '../components/DigitalTimer';
import { ExerciseLog, Session, useProfile, useWorkouts } from '../store';
import { EXERCISE_MAP } from '../data/exercises';
import { Program, targetReps } from '../data/programs';
import { bestLifts, clock, e1rm, fmt, kcalFor, lastWeight, sessionSetCount, sessionVolume } from '../lib/metrics';
import { fmtWeight, kgToUnit, unitToKg } from '../lib/units';
import type { Unit } from '../lib/units';
import { startWeights } from '../lib/plan';
import { resolveExercise } from '../lib/equipment';
import HelpModal from '../components/HelpModal';
import PlateCalculator from '../components/PlateCalculator';
import { Confetti, PulseGlow } from '../components/Confetti';
import { hapticLight, hapticMedium, hapticSuccess } from '../lib/haptics';
import { loadSounds, playBeep, playTick, unloadSounds } from '../lib/sounds';
import type { Nav } from '../nav';

type SetRow = { weight: string; reps: string; done: boolean };
type Row = { exerciseId: string; sets: SetRow[] };

const REST_SECONDS = 90;

function initRows(
  program: Program | undefined,
  unit: Unit,
  startKg: (id: string) => number,
  owned: string[] | null
): Row[] {
  if (!program) return [];
  return program.exercises.map((pe) => {
    const exerciseId = resolveExercise(pe.exerciseId, owned).id;
    const w = startKg(exerciseId);
    return {
      exerciseId,
      sets: Array.from({ length: pe.sets }, () => ({
        weight: w ? fmtWeight(w, unit) : '',
        reps: String(targetReps(pe.reps)),
        done: false,
      })),
    };
  });
}

/** Height of the on-screen keyboard (0 when closed). Needed because the screen does not resize for it. */
function useKeyboardHeight() {
  const [h, setH] = useState(0);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) =>
      setH(e.endCoordinates.height)
    );
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setH(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return h;
}

/** The workout clock keeps its own one-second timer, so the whole list does not re-render every second. */
function ElapsedClock({ startedAt }: { startedAt: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return <DigitalTimer seconds={Math.floor((now - startedAt) / 1000)} />;
}

/** Rest countdown with ticks for the last 3 seconds and a beep at zero. Also keeps its own timer. */
function RestBar({
  endAt,
  onAdd,
  onSkip,
  onDone,
  styles,
}: {
  endAt: number;
  onAdd: () => void;
  onSkip: () => void;
  onDone: () => void;
  styles: Styles;
}) {
  const c = useColors();
  const calc = () => Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
  const [left, setLeft] = useState(calc);
  const finished = useRef(false);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    finished.current = false;
    const tick = () => setLeft(Math.max(0, Math.ceil((endAt - Date.now()) / 1000)));
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [endAt]);

  useEffect(() => {
    if (left > 0 && left <= 3) playTick();
    if (left === 0 && !finished.current) {
      finished.current = true;
      doneRef.current();
    }
  }, [left]);

  return (
    <View style={styles.rest}>
      <View style={{ flex: 1, gap: 4 }}>
        <Label style={{ color: c.muted }}>Rest</Label>
        <DigitalTimer seconds={left} size="small" style={{ alignSelf: 'flex-start' }} />
      </View>
      <Pressable onPress={onAdd} style={styles.restBtn}>
        <Text style={{ color: c.accent, fontWeight: '700' }}>+30s</Text>
      </Pressable>
      <Pressable onPress={onSkip} style={styles.restBtn}>
        <Text style={{ color: c.accent, fontWeight: '700' }}>Skip</Text>
      </Pressable>
    </View>
  );
}

type CardProps = {
  ei: number;
  row: Row;
  name: string;
  target?: string;
  unit: Unit;
  barbell: boolean;
  styles: Styles;
  onCardLayout: (ei: number, y: number) => void;
  onPatch: (ei: number, si: number, p: Partial<SetRow>) => void;
  onToggle: (ei: number, si: number) => void;
  onAddSet: (ei: number) => void;
  onHelp: (id: string) => void;
  onCalc: (ei: number, si: number) => void;
  onFocusRow: (ei: number, rowY: number) => void;
};

/** One exercise. memo() means it only re-draws when its own sets change. */
const ExerciseCard = memo(function ExerciseCard(p: CardProps) {
  const c = useColors();
  const s = p.styles;
  const rowY = useRef<Record<number, number>>({});

  return (
    <Panel style={{ gap: 10 }} onLayout={(e) => p.onCardLayout(p.ei, e.nativeEvent.layout.y)}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Text style={s.exName}>{p.name}</Text>
          {p.target && <Label style={{ color: c.muted, marginTop: 3 }}>Target {p.target}</Label>}
        </View>
        <Pressable onPress={() => p.onHelp(p.row.exerciseId)} style={s.helpBtn} hitSlop={8}>
          <Ionicons name="help" size={18} color={c.accent} />
        </Pressable>
      </View>
      <View style={s.setHead}>
        <Label style={[s.cSet, { color: c.muted }]}>Set</Label>
        <Label style={[s.cIn, { color: c.muted }]}>{p.unit}</Label>
        <Label style={[s.cIn, { color: c.muted }]}>Reps</Label>
        <View style={s.cCheck} />
      </View>
      {p.row.sets.map((x, si) => (
        <View key={si} style={s.setRow} onLayout={(e) => (rowY.current[si] = e.nativeEvent.layout.y)}>
          <Text style={[s.cSet, s.setNum]}>{si + 1}</Text>
          <TextInput
            style={[s.input, x.done && s.inputDone]}
            value={x.weight}
            onChangeText={(t) => p.onPatch(p.ei, si, { weight: t })}
            onFocus={() => (p.barbell ? p.onCalc(p.ei, si) : p.onFocusRow(p.ei, rowY.current[si] ?? 0))}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={c.muted}
            selectTextOnFocus
          />
          <TextInput
            style={[s.input, x.done && s.inputDone]}
            value={x.reps}
            onChangeText={(t) => p.onPatch(p.ei, si, { reps: t })}
            onFocus={() => p.onFocusRow(p.ei, rowY.current[si] ?? 0)}
            keyboardType="number-pad"
            placeholder="0"
            placeholderTextColor={c.muted}
            selectTextOnFocus
          />
          <Pressable onPress={() => p.onToggle(p.ei, si)} style={[s.check, x.done && { backgroundColor: c.accent }]}>
            <Ionicons name="checkmark" size={20} color={x.done ? c.onAccent : c.muted} />
          </Pressable>
        </View>
      ))}
      <Pressable onPress={() => p.onAddSet(p.ei)} style={s.addSet}>
        <Ionicons name="add" size={16} color={c.accent} />
        <Text style={{ color: c.accent, fontWeight: '700', fontSize: 13 }}>Add set</Text>
      </Pressable>
    </Panel>
  );
});

export default function SessionScreen({ nav, programId }: { nav: Nav; programId: string }) {
  const c = useColors();
  const s = useMemo(() => makeStyles(c), [c]);
  const top = useTopPad();
  const { programs, sessions, addSession } = useWorkouts();
  const { bodyweight, profile, unit } = useProfile();
  const program = programs.find((p) => p.id === programId);

  const [rows, setRows] = useState<Row[]>(() => {
    const plan = startWeights(profile, sessions);
    return initRows(program, unit, (id) => lastWeight(sessions, id) || plan[id] || 0, profile.equipment);
  });
  const rowsRef = useRef(rows);
  rowsRef.current = rows;

  const [helpId, setHelpId] = useState<string | null>(null);
  const [calc, setCalc] = useState<{ ei: number; si: number } | null>(null);
  const startedAt = useRef(Date.now());
  const [restEnd, setRestEnd] = useState<number | null>(null);
  const [summary, setSummary] = useState<{ session: Session; prs: string[] } | null>(null);

  // ---- scrolling: keep the typed-in row visible above the keyboard ----
  const kb = useKeyboardHeight();
  const scrollRef = useRef<ScrollView>(null);
  const cardY = useRef<Record<number, number>>({});
  const pendingY = useRef<number | null>(null);

  const scrollToPending = useCallback(() => {
    if (pendingY.current === null) return;
    scrollRef.current?.scrollTo({ y: Math.max(0, pendingY.current - 170), animated: true });
  }, []);

  const onCardLayout = useCallback((ei: number, y: number) => {
    cardY.current[ei] = y;
  }, []);

  const onFocusRow = useCallback(
    (ei: number, rowY: number) => {
      pendingY.current = (cardY.current[ei] ?? 0) + rowY;
      setTimeout(scrollToPending, 200);
    },
    [scrollToPending]
  );

  useEffect(() => {
    if (kb > 0) scrollToPending(); // the extra bottom space exists now, so the scroll can reach the row
    else pendingY.current = null;
  }, [kb, scrollToPending]);

  useEffect(() => {
    loadSounds();
    return () => unloadSounds();
  }, []);

  useEffect(() => {
    if (!program) nav.back();
  }, [program]);

  const doneCount = rows.reduce((n, r) => n + r.sets.filter((x) => x.done).length, 0);

  const patch = useCallback(
    (ei: number, si: number, p: Partial<SetRow>) =>
      setRows((rs) =>
        rs.map((r, i) => (i !== ei ? r : { ...r, sets: r.sets.map((x, j) => (j !== si ? x : { ...x, ...p })) }))
      ),
    []
  );

  const toggle = useCallback(
    (ei: number, si: number) => {
      const cur = rowsRef.current[ei].sets[si];
      patch(ei, si, { done: !cur.done });
      if (!cur.done) {
        setRestEnd(Date.now() + REST_SECONDS * 1000);
        hapticLight();
      }
    },
    [patch]
  );

  const addSet = useCallback(
    (ei: number) =>
      setRows((rs) =>
        rs.map((r, i) => {
          if (i !== ei) return r;
          const last = r.sets[r.sets.length - 1] ?? { weight: '', reps: '8', done: false };
          return { ...r, sets: [...r.sets, { ...last, done: false }] };
        })
      ),
    []
  );

  const openHelp = useCallback((id: string) => setHelpId(id), []);
  const openCalc = useCallback((ei: number, si: number) => {
    Keyboard.dismiss();
    setCalc({ ei, si });
  }, []);

  const onRestDone = useCallback(() => {
    setRestEnd(null);
    Vibration.vibrate(400);
    hapticMedium();
    playBeep();
  }, []);

  const finish = () => {
    const elapsed = Math.floor((Date.now() - startedAt.current) / 1000);
    const logged: ExerciseLog[] = rows
      .map((r) => ({
        exerciseId: r.exerciseId,
        sets: r.sets
          .filter((x) => x.done)
          .map((x) => ({
            weight: unitToKg(parseFloat(x.weight.replace(',', '.')) || 0, unit),
            reps: parseInt(x.reps, 10) || 0,
          }))
          .filter((x) => x.reps > 0),
      }))
      .filter((e) => e.sets.length > 0);

    if (logged.length === 0) {
      Alert.alert('No sets logged', 'Tap the check mark on at least one set to save this session.');
      return;
    }

    const before = bestLifts(sessions);
    const prs: string[] = [];
    for (const e of logged) {
      const topSet = e.sets.reduce((a, x) => (e1rm(x.weight, x.reps) > e1rm(a.weight, a.reps) ? x : a), e.sets[0]);
      const v = e1rm(topSet.weight, topSet.reps);
      if (v > 0 && v > (before[e.exerciseId]?.e1rm ?? 0)) {
        prs.push(`${EXERCISE_MAP[e.exerciseId]?.name}: ${fmtWeight(topSet.weight, unit)} ${unit} x ${topSet.reps}`);
      }
    }
    if (prs.length > 0) hapticSuccess();

    const session: Session = {
      id: String(Date.now()),
      programId,
      programName: program?.name ?? 'Workout',
      endedAt: Date.now(),
      durationSec: elapsed,
      exercises: logged,
    };
    addSession(session);
    setRestEnd(null);
    setSummary({ session, prs });
  };

  const requestExit = (): boolean => {
    if (summary) {
      nav.tab({ name: 'home' });
      return true;
    }
    Alert.alert('Abort workout?', doneCount > 0 ? 'Your logged sets will be lost.' : 'Nothing has been logged yet.', [
      { text: 'Keep training', style: 'cancel' },
      { text: 'Abort', style: 'destructive', onPress: nav.back },
    ]);
    return true;
  };
  const exitRef = useRef(requestExit);
  exitRef.current = requestExit;

  useEffect(() => {
    nav.setGuard(() => exitRef.current());
    return () => nav.setGuard(null);
  }, [nav]);

  if (!program) return <View style={s.root} />;

  if (summary) {
    const { session, prs } = summary;
    const stats = [
      { k: 'Volume', v: `${fmt(kgToUnit(sessionVolume(session), unit))} ${unit}` },
      { k: 'Sets', v: String(sessionSetCount(session)) },
      { k: 'Time', v: clock(session.durationSec) },
      { k: 'Burn (est.)', v: `${kcalFor(session.durationSec, bodyweight)} kcal` },
    ];
    return (
      <View style={s.root}>
        <Header title="Workout complete" />
        <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 40, gap: 14 }}>
          <Panel style={{ gap: 14 }}>
            <Label>{session.programName}</Label>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
              {stats.map((x) => (
                <View key={x.k} style={{ width: '45%' }}>
                  <Label style={{ color: c.muted }}>{x.k}</Label>
                  <Text style={{ color: c.text, fontFamily: mono, fontSize: 20, fontWeight: '800', marginTop: 4 }}>
                    {x.v}
                  </Text>
                </View>
              ))}
            </View>
          </Panel>
          {prs.length > 0 && (
            <Panel style={{ gap: 8, borderColor: c.accent, borderWidth: 1.5, overflow: 'hidden' }}>
              <PulseGlow />
              <Label>New personal bests</Label>
              {prs.map((p) => (
                <Text key={p} style={{ color: c.text, fontSize: 14 }}>
                  {p}
                </Text>
              ))}
            </Panel>
          )}
          <Button title="Back to base" icon="home" onPress={() => nav.tab({ name: 'home' })} />
        </ScrollView>
        {prs.length > 0 && <Confetti />}
      </View>
    );
  }

  return (
    <View style={s.root}>
      <View style={{ paddingTop: top, paddingHorizontal: 18, paddingBottom: 14, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
          <RoundButton icon="chevron-back" onPress={() => exitRef.current()} />
          <Text
            style={{
              flex: 1,
              color: c.text,
              fontSize: 26,
              lineHeight: 32,
              fontFamily: fonts.display,
              textTransform: 'uppercase',
              letterSpacing: 0.5,
              paddingTop: 2,
            }}
          >
            {program.name}
          </Text>
        </View>
        <ElapsedClock startedAt={startedAt.current} />
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 220 + kb, gap: 12 }}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
      >
        {rows.map((row, ei) => {
          const ex = EXERCISE_MAP[row.exerciseId];
          const pe = program.exercises[ei];
          return (
            <ExerciseCard
              key={`${row.exerciseId}-${ei}`}
              ei={ei}
              row={row}
              name={ex?.name ?? ''}
              target={pe ? `${pe.sets} x ${pe.reps}` : undefined}
              unit={unit}
              barbell={!!ex?.equipment.includes('barbell')}
              styles={s}
              onCardLayout={onCardLayout}
              onPatch={patch}
              onToggle={toggle}
              onAddSet={addSet}
              onHelp={openHelp}
              onCalc={openCalc}
              onFocusRow={onFocusRow}
            />
          );
        })}
      </ScrollView>

      {/* hidden (not removed) while typing, so the rest timer keeps counting */}
      <View style={[s.bottom, kb > 0 && { display: 'none' }]}>
        {restEnd !== null && (
          <RestBar
            endAt={restEnd}
            onAdd={() => setRestEnd((r) => (r ? r + 30000 : r))}
            onSkip={() => setRestEnd(null)}
            onDone={onRestDone}
            styles={s}
          />
        )}
        <Button title={`Finish workout (${doneCount} sets)`} icon="checkmark-done" onPress={finish} />
      </View>

      <PlateCalculator
        visible={!!calc}
        unit={unit}
        initial={calc ? rows[calc.ei].sets[calc.si].weight : ''}
        onClose={() => setCalc(null)}
        onApply={(v) => calc && patch(calc.ei, calc.si, { weight: v })}
      />
      <HelpModal exerciseId={helpId} onClose={() => setHelpId(null)} />
    </View>
  );
}

type Styles = ReturnType<typeof makeStyles>;

const makeStyles = (c: Colors) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: c.bg },
    exName: { color: c.text, fontSize: 16, fontWeight: '800' },
    helpBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      borderWidth: 1,
      borderColor: c.edge,
      backgroundColor: c.panelRaised,
      alignItems: 'center',
      justifyContent: 'center',
    },
    setHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    setRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    cSet: { width: 30, textAlign: 'center' },
    cIn: { flex: 1, textAlign: 'center' },
    cCheck: { width: 42 },
    setNum: { color: c.muted, fontFamily: mono, fontSize: 14 },
    input: {
      flex: 1,
      height: 42,
      borderRadius: radius.small,
      backgroundColor: c.panelRaised,
      borderWidth: 1,
      borderColor: c.edge,
      color: c.text,
      fontFamily: mono,
      fontSize: 16,
      textAlign: 'center',
      padding: 0,
    },
    inputDone: { opacity: 0.55 },
    check: {
      width: 42,
      height: 42,
      borderRadius: 21,
      borderWidth: 1,
      borderColor: c.edge,
      alignItems: 'center',
      justifyContent: 'center',
    },
    addSet: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 6 },
    bottom: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      padding: 18,
      paddingBottom: 24,
      gap: 10,
      backgroundColor: c.bg,
      borderTopWidth: 1,
      borderTopColor: c.edge,
    },
    rest: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: c.panel,
      borderWidth: 1,
      borderColor: c.edge,
      borderRadius: radius.card,
      paddingVertical: 10,
      paddingHorizontal: 14,
    },
    restBtn: {
      paddingVertical: 6,
      paddingHorizontal: 12,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: c.edge,
    },
  });
