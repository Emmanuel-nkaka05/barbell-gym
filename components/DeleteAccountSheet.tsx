import React, { useEffect, useState } from 'react';
import { Modal, Text, TextInput, View } from 'react-native';
import { fonts, radius, useColors } from '../theme';
import { Button, Label, RoundButton } from './Panel';
import { useCloud } from '../lib/CloudContext';
import { auth } from '../lib/firebase';

/** Asks for confirmation, re-checks the person's identity, then permanently deletes the online account. */
export default function DeleteAccountSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const c = useColors();
  const cloud = useCloud();
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const providers = auth.currentUser?.providerData.map((p) => p.providerId) ?? [];
  const needsPassword = providers.includes('password');

  useEffect(() => {
    if (visible) {
      setPw('');
      setErr(null);
    }
  }, [visible]);

  const run = async () => {
    setBusy(true);
    setErr(null);
    const e = await cloud.deleteAccount(needsPassword && pw ? pw : undefined);
    setBusy(false);
    if (e) setErr(e);
    else onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end' }}>
        <View
          style={{
            backgroundColor: c.bg,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            borderWidth: 1,
            borderColor: c.edge,
            padding: 18,
            gap: 14,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Text style={{ flex: 1, color: c.text, fontSize: 22, fontFamily: fonts.display, textTransform: 'uppercase' }}>
              Delete account
            </Text>
            <RoundButton icon="close" onPress={onClose} />
          </View>

          <Text style={{ color: c.text, fontSize: 14, lineHeight: 21 }}>
            This permanently deletes your online account: your sign-in, display name, personal ID, profile photo and
            leaderboard entry. It cannot be undone.
          </Text>
          <Text style={{ color: c.muted, fontSize: 13, lineHeight: 19 }}>
            Your workouts are stored only on this phone and are not removed. Use "Erase workout data" on the Profile
            screen if you want those gone too.
          </Text>

          {needsPassword ? (
            <>
              <Label>Enter your password to confirm</Label>
              <TextInput
                value={pw}
                onChangeText={setPw}
                secureTextEntry
                autoCapitalize="none"
                placeholder="Password"
                placeholderTextColor={c.muted}
                style={{
                  height: 48,
                  borderRadius: radius.small,
                  backgroundColor: c.panelRaised,
                  borderWidth: 1,
                  borderColor: c.edge,
                  color: c.text,
                  paddingHorizontal: 14,
                  fontSize: 16,
                }}
              />
            </>
          ) : (
            <Text style={{ color: c.muted, fontSize: 13 }}>You will be asked to confirm with Google.</Text>
          )}

          {err && <Text style={{ color: c.red, fontSize: 13, lineHeight: 19 }}>{err}</Text>}

          <Button
            title={busy ? 'Deleting...' : 'Delete forever'}
            icon="trash"
            onPress={run}
            disabled={busy || (needsPassword && !pw && !providers.includes('google.com'))}
          />
          <Button title="Keep my account" variant="ghost" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}
