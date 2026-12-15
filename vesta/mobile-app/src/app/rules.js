// rules.js — the detection rules (same table the web dashboard edits). Opened from Settings.
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Card, Screen, ui } from '../components/ui';
import { loadSettings, saveSettings } from '../lib/data';
import { colors, themedStyles } from '../theme';

// Limits match the database checks
const FIELDS = [
  { key: 'confidence', label: 'Confidence threshold', hint: 'How sure the model must be', unit: '', min: 0.1, max: 0.95 },
  { key: 'persistence_seconds', label: 'Persistence window', hint: 'Seconds a violation must last', unit: 's', min: 0.5, max: 10 },
  { key: 'persistence_percent', label: 'Frames needed', hint: 'Share of frames in that window', unit: '%', min: 10, max: 100 },
  { key: 'cooldown_seconds', label: 'Cooldown per item', hint: 'Wait before the same item alerts again', unit: 's', min: 5, max: 3600 },
];

export default function Rules() {
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    loadSettings()
      .then((d) => d && setForm(Object.fromEntries(FIELDS.map((f) => [f.key, String(d[f.key])]))))
      .catch((e) => Alert.alert("Couldn't load the rules", e.message));
  }, []);

  async function save() {
    for (const f of FIELDS) {
      const n = Number(form[f.key]);
      if (Number.isNaN(n) || n < f.min || n > f.max) {
        Alert.alert('Check the values', `${f.label} must be between ${f.min} and ${f.max}.`);
        return;
      }
    }
    setBusy(true);
    try {
      await saveSettings(Object.fromEntries(FIELDS.map((f) => [f.key, Number(form[f.key])])));
      Alert.alert('Saved', 'The detector uses the new values the next time it starts.');
    } catch (e) {
      Alert.alert("Couldn't save", e.message);
    }
    setBusy(false);
  }

  if (!form) return <ActivityIndicator style={{ marginTop: 40 }} color={colors.accent} />;

  return (
    <Screen tabs={false}>
      <Card>
        {FIELDS.map((f, i) => (
          <View key={f.key} style={[s.row, i < FIELDS.length - 1 && s.line]}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontSize: 15 }}>{f.label}</Text>
              <Text style={ui.muted}>{f.hint}</Text>
            </View>
            <TextInput
              style={s.input}
              value={form[f.key]}
              onChangeText={(t) => setForm({ ...form, [f.key]: t })}
              keyboardType="decimal-pad"
            />
            <Text style={[ui.muted, { width: 16 }]}>{f.unit}</Text>
          </View>
        ))}
      </Card>
      <Button title="Save rules" onPress={save} busy={busy} />
    </Screen>
  );
}

const s = themedStyles(() => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  line: { borderBottomWidth: 1, borderBottomColor: colors.line },
  input: {
    width: 76,
    backgroundColor: colors.bg,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    textAlign: 'right',
    color: colors.text,
    fontSize: 15,
  },
}));
