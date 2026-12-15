// (tabs)/settings.js — profile (photo + name), required PPE switches, dark mode, fingerprint lock,
// detection rules, sign out.
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Avatar, Button, Card, CardTitle, Header, Screen, ui } from '../../components/ui';
import { useAppearance } from '../../lib/appearance';
import { loadSettings, saveSettings } from '../../lib/data';
import { useLock } from '../../lib/lock';
import { useProfile } from '../../lib/profile';
import { unregisterPush } from '../../lib/push';
import { supabase } from '../../lib/supabase';
import { colors, ITEMS, themedStyles } from '../../theme';

function ProfileCard() {
  const profile = useProfile();
  const [busy, setBusy] = useState('');
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');

  async function run(kind, fn) {
    setBusy(kind);
    try {
      await fn();
    } catch (e) {
      Alert.alert("Couldn't update your profile", e.message);
    }
    setBusy('');
  }

  return (
    <Card style={{ alignItems: 'center', paddingVertical: 20 }}>
      <Pressable onPress={() => run('photo', profile.changePhoto)} accessibilityLabel="Change photo">
        <Avatar url={profile.avatarUrl} size={92} />
        <View style={s.cameraBadge}>
          {busy === 'photo' ? <ActivityIndicator size="small" color={colors.onAccent} /> : <Ionicons name="camera" size={15} color={colors.onAccent} />}
        </View>
      </Pressable>

      {editing ? (
        <View style={s.nameRow}>
          <TextInput
            style={s.nameInput}
            value={name}
            onChangeText={setName}
            autoFocus
            maxLength={40}
            placeholder="Your name"
            placeholderTextColor={colors.muted}
            onSubmitEditing={() => run('name', async () => { await profile.setName(name); setEditing(false); })}
          />
          <Pressable onPress={() => run('name', async () => { await profile.setName(name); setEditing(false); })} hitSlop={8}>
            <Ionicons name="checkmark-circle" size={28} color={colors.accent} />
          </Pressable>
        </View>
      ) : (
        <Pressable onPress={() => { setName(profile.name); setEditing(true); }} style={s.nameRow} hitSlop={6}>
          <Text style={s.name}>{profile.name}</Text>
          <Ionicons name="pencil" size={14} color={colors.muted} />
        </Pressable>
      )}
      <Text style={ui.muted}>{profile.email}</Text>

      <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
        <Button title="Change photo" onPress={() => run('photo', profile.changePhoto)} style={s.smallBtn} />
        {profile.avatarPath ? (
          <Button title="Remove" variant="soft" busy={busy === 'remove'} onPress={() => run('remove', profile.removePhoto)} style={s.smallBtn} />
        ) : null}
      </View>
    </Card>
  );
}

// Which PPE items must be worn. Switched-off items are still detected but raise no alert.
function RequiredItems() {
  const [items, setItems] = useState(null);

  useEffect(() => {
    loadSettings()
      .then((d) => setItems(d?.required_items ?? ITEMS.map((i) => i.item)))
      .catch((e) => Alert.alert("Couldn't load settings", e.message));
  }, []);

  async function toggle(item, on) {
    const next = on ? [...items, item] : items.filter((x) => x !== item);
    setItems(next); // show the change at once
    try {
      await saveSettings({ required_items: next });
    } catch (e) {
      setItems(items); // undo if saving failed
      Alert.alert("Couldn't save", e.message);
    }
  }

  return (
    <Card>
      <CardTitle>Required PPE</CardTitle>
      {!items ? (
        <ActivityIndicator color={colors.accent} />
      ) : (
        ITEMS.map((i, k) => (
          <View key={i.item} style={[s.switchRow, k < ITEMS.length - 1 && s.line]}>
            <Ionicons name={i.icon} size={18} color={colors.muted} />
            <Text style={{ flex: 1, color: colors.text, fontSize: 15 }}>{i.label}</Text>
            <Switch
              value={items.includes(i.item)}
              onValueChange={(on) => toggle(i.item, on)}
              trackColor={{ false: colors.switchOff, true: colors.accent }}
              thumbColor="#fff"
            />
          </View>
        ))
      )}
      <Text style={[ui.muted, { marginTop: 8 }]}>Switched-off items are still detected but don't raise alerts.</Text>
    </Card>
  );
}

// Dark mode on/off (saved on this phone only). Switching redraws the whole app,
// which drops it back on Home, so we come straight back to Settings afterwards.
function AppearanceCard() {
  const { mode, setMode } = useAppearance();
  function flip(on) {
    setMode(on ? 'dark' : 'light');
    setTimeout(() => router.navigate('/settings'), 50);
  }
  return (
    <Card>
      <CardTitle>Appearance</CardTitle>
      <View style={s.switchRow}>
        <Ionicons name={mode === 'dark' ? 'moon' : 'moon-outline'} size={18} color={colors.muted} />
        <Text style={{ flex: 1, color: colors.text, fontSize: 15 }}>Dark mode</Text>
        <Switch
          value={mode === 'dark'}
          onValueChange={flip}
          trackColor={{ false: colors.switchOff, true: colors.accent }}
          thumbColor="#fff"
        />
      </View>
    </Card>
  );
}

// Fingerprint lock on/off (saved on this phone only)
function SecurityCard() {
  const lock = useLock();
  return (
    <Card>
      <CardTitle>Security</CardTitle>
      <View style={s.switchRow}>
        <Ionicons name="finger-print" size={18} color={colors.muted} />
        <Text style={{ flex: 1, color: colors.text, fontSize: 15 }}>Fingerprint lock</Text>
        <Switch
          value={lock.enabled && lock.available}
          disabled={!lock.available}
          onValueChange={(on) => lock.setLockEnabled(on)}
          trackColor={{ false: colors.switchOff, true: colors.accent }}
          thumbColor="#fff"
        />
      </View>
      <Text style={[ui.muted, { marginTop: 8 }]}>
        {lock.available
          ? 'Asks for your fingerprint when VESTA opens, and after 30 s away.'
          : 'Add a fingerprint in your phone settings to use this.'}
      </Text>
    </Card>
  );
}

export default function Settings() {
  const [busy, setBusy] = useState(false);

  async function signOut() {
    setBusy(true);
    await unregisterPush(); // this phone stops getting alerts
    await supabase.auth.signOut();
  }

  return (
    <Screen>
      <Header title="Settings" />
      <ProfileCard />
      <RequiredItems />
      <AppearanceCard />
      <SecurityCard />

      <Pressable onPress={() => router.push('/rules')} style={({ pressed }) => [ui.card, s.linkRow, pressed && { opacity: 0.7 }]}>
        <Ionicons name="options-outline" size={18} color={colors.muted} />
        <Text style={{ flex: 1, color: colors.text, fontSize: 15 }}>Detection rules</Text>
        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
      </Pressable>

      <Button title="Sign out" variant="danger" icon="log-out-outline" onPress={signOut} busy={busy} />
    </Screen>
  );
}

const s = themedStyles(() => ({
  cameraBadge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.accent,
    borderWidth: 2,
    borderColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 },
  name: { fontSize: 19, fontWeight: '600', color: colors.text },
  nameInput: {
    minWidth: 160,
    backgroundColor: colors.bg,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 16,
    color: colors.text,
  },
  smallBtn: { paddingVertical: 10, paddingHorizontal: 18 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  line: { borderBottomWidth: 1, borderBottomColor: colors.line },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
}));
