import React, { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { fonts, mono, useColors } from '../theme';
import { Label, Panel } from './Panel';
import { useProfile, useWorkouts } from '../store';
import { bestLifts, computeMetrics, fmt, startOfWeek } from '../lib/metrics';
import { kgToUnit } from '../lib/units';
import type { Nav } from '../nav';

const WEEK_GOAL = 4;

export default function WeeklyRecap({ nav }: { nav: Nav }) {
  const c = useColors();
  const { sessions } = useWorkouts();
  const { bodyweight, unit, profile } = useProfile();

  const m = useMemo(() => computeMetrics(sessions, bodyweight), [sessions, bodyweight]);

  // A personal best this week = an exercise whose best estimated 1RM this week beats everything before this week.
  const prs = useMemo(() => {
    const start = startOfWeek(new Date()).getTime();
    const before = bestLifts(sessions.filter((s) => s.endedAt < start));
    const week = bestLifts(sessions.filter((s) => s.endedAt >= start));
    return Object.entries(week).filter(([id, b]) => b.e1rm > (before[id]?.e1rm ?? 0)).length;
  }, [sessions]);

  if (m.weekSessions === 0) {
    return (
      <Panel style={{ alignItems: 'center', padding: 24, gap: 12, borderColor: c.accent, borderWidth: 1 }}>
        <View
          style={{
            width: 60,
            height: 60,
            borderRadius: 30,
            backgroundColor: c.panelRaised,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="barbell" size={30} color={c.accent} />
        </View>
        <Text style={{ color: c.text, fontFamily: fonts.display, fontSize: 22, textAlign: 'center' }}>
          YOUR WEEK STARTS HERE
        </Text>
        <Text style={{ color: c.muted, fontFamily: mono, fontSize: 13, textAlign: 'center', lineHeight: 20 }}>
          You have not logged a workout this week. Finish one session to see your stats and progress.
        </Text>
        <Pressable
          onPress={() => nav.tab({ name: 'workouts' })}
          style={{ marginTop: 8, paddingVertical: 10, paddingHorizontal: 20, borderRadius: 20, backgroundColor: c.accent }}
        >
          <Text style={{ color: c.onAccent, fontFamily: fonts.bodyBold, fontSize: 14 }}>Start training</Text>
        </Pressable>
      </Panel>
    );
  }

  const volume = kgToUnit(m.weekVolume, unit);
  const first = (profile.name || 'Agent').split(' ')[0];
  const left = WEEK_GOAL - m.weekSessions;

  const stats = [
    { k: 'Sessions', v: `${m.weekSessions}/${WEEK_GOAL}` },
    { k: 'Volume', v: `${fmt(volume)} ${unit}` },
    { k: 'New PRs', v: String(prs) },
    { k: 'Burn (est.)', v: `${fmt(m.weekKcal)} kcal` },
  ];

  return (
    <Panel style={{ gap: 12, backgroundColor: c.panelRaised, borderColor: c.accent, borderWidth: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Label style={{ color: c.accent }}>Weekly recap</Label>
        <Ionicons name="trophy" size={18} color={c.accent} />
      </View>

      <Text style={{ color: c.text, fontFamily: fonts.display, fontSize: 20 }}>Great work, {first}.</Text>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 12, marginTop: 4 }}>
        {stats.map((x) => (
          <View key={x.k} style={{ width: '50%' }}>
            <Label style={{ color: c.muted }}>{x.k}</Label>
            <Text style={{ color: c.text, fontFamily: mono, fontSize: 20, fontWeight: '800', marginTop: 2 }}>{x.v}</Text>
          </View>
        ))}
      </View>

      <View style={{ height: 1, backgroundColor: c.edge }} />

      <Text style={{ color: c.muted, fontFamily: mono, fontSize: 12, lineHeight: 18 }}>
        {left <= 0
          ? "You hit this week's goal. Keep the momentum going."
          : `${left} more ${left === 1 ? 'session' : 'sessions'} to hit your goal of ${WEEK_GOAL} this week.`}
      </Text>
    </Panel>
  );
}
