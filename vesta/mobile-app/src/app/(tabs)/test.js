// (tabs)/test.js — check every part before a demo: detector, ESP32 buzzer, push on this phone.
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Card, Header, Screen, ui } from '../../components/ui';
import { isOnline, requestBuzz, useNow, useSystemStatus } from '../../lib/data';
import { registerForPush, sendTestPush } from '../../lib/push';
import { colors, themedStyles } from '../../theme';

function Check({ label, ok, text }) {
  const color = ok == null ? colors.muted : ok ? colors.good : colors.bad;
  return (
    <View style={s.check}>
      <Text style={{ color: colors.text, fontSize: 15 }}>{label}</Text>
      <Text style={{ color, fontSize: 14 }}>● {text}</Text>
    </View>
  );
}

// Result line under a button: green ok, red error
function Result({ result }) {
  if (!result) return null;
  return <Text style={{ color: result.ok ? colors.good : colors.bad, marginTop: 10, textAlign: 'center' }}>{result.text}</Text>;
}

export default function Test() {
  const status = useSystemStatus();
  const now = useNow();
  const online = isOnline(status, now);
  const [push, setPush] = useState(null);
  const [busy, setBusy] = useState('');
  const [buzzResult, setBuzzResult] = useState(null);
  const [pushResult, setPushResult] = useState(null);

  useEffect(() => {
    registerForPush().then(setPush);
  }, []);

  async function ring() {
    setBusy('buzz');
    setBuzzResult(null);
    try {
      const row = await requestBuzz();
      setBuzzResult(row.status === 'ok' ? { ok: true, text: 'The buzzer rang.' } : { ok: false, text: row.message || 'The ESP32 did not answer.' });
    } catch (e) {
      setBuzzResult({ ok: false, text: e.message });
    }
    setBusy('');
  }

  async function notify() {
    setBusy('push');
    setPushResult(null);
    try {
      await sendTestPush();
      setPushResult({ ok: true, text: 'Sent. It should arrive in a few seconds.' });
    } catch (e) {
      setPushResult({ ok: false, text: e.message });
    }
    setBusy('');
  }

  return (
    <Screen>
      <Header title="Test" />
      <Text style={[ui.muted, { marginTop: -6, marginBottom: 12 }]}>Check each part before a demo</Text>

      <Card>
        <Check label="Detector" ok={status ? online : null} text={online ? 'Running' : status ? 'Stopped' : 'Never started'} />
        <Check
          label="ESP32 buzzer"
          ok={online ? status.esp32Online : null}
          text={online ? (status.esp32Online ? 'Reachable' : 'Not reachable') : 'Unknown'}
        />
        <Check label="Push on this phone" ok={push ? !push.error : null} text={push ? (push.error ? 'Off' : 'On') : 'Checking…'} />
        {push?.error ? <Text style={[ui.muted, { marginTop: 4 }]}>{push.error}</Text> : null}
      </Card>

      <View style={s.hero}>
        <View style={s.heroIcon}>
          <Ionicons name="notifications" size={26} color={colors.accent} />
        </View>
        <Text style={s.heroTitle}>Test buzzer</Text>
        <Text style={[ui.muted, { textAlign: 'center', marginBottom: 12 }]}>
          Asks the detector on the laptop to ring the ESP32 for 1.5 s
        </Text>
        <Button title="Ring now" icon="volume-high-outline" onPress={ring} busy={busy === 'buzz'} style={{ alignSelf: 'stretch' }} />
        <Result result={buzzResult} />
      </View>

      <Card style={{ alignItems: 'center' }}>
        <Ionicons name="phone-portrait-outline" size={24} color={colors.text} />
        <Text style={s.heroTitle}>Test notification</Text>
        <Text style={[ui.muted, { textAlign: 'center', marginBottom: 12 }]}>Sends a notification to this phone only</Text>
        <Button title="Send to this phone" variant="dark" onPress={notify} busy={busy === 'push'} style={{ alignSelf: 'stretch' }} />
        <Result result={pushResult} />
      </Card>
    </Screen>
  );
}

const s = themedStyles(() => ({
  check: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 7 },
  hero: { backgroundColor: colors.accentSoft, borderRadius: 22, padding: 18, alignItems: 'center', marginBottom: 12 },
  heroIcon: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  heroTitle: { fontSize: 17, fontWeight: '600', color: colors.text, marginTop: 8, marginBottom: 2 },
}));
