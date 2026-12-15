// LockScreen.js — covers the app until the fingerprint is accepted.
// Same look as the loading screen (Splash.js). Asks for the finger straight away.
// No SVG waves here: on Android they could stay painted on top of Home after unlocking.
import { Ionicons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLock } from '../lib/lock';
import { brandScreen, Logo } from './brand';


export default function LockScreen() {
  const { unlock } = useLock();
  const c = brandScreen();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    unlock(); // show the fingerprint prompt as soon as the screen appears
  }, [unlock]);

  return (
    <View style={[s.page, { backgroundColor: c.bg }]}>
      <View style={{ paddingTop: insets.top + 24, paddingHorizontal: 24 }}>
        <Logo size={44} badge={c.text} mark={c.bg} />
        <Text style={[s.title, { color: c.text }]}>Locked.</Text>
        <Text style={[s.sub, { color: c.sub }]}>Keeps alerts and photos private.</Text>

        <Pressable onPress={unlock} style={({ pressed }) => [s.finger, { backgroundColor: c.pill }, pressed && { opacity: 0.7 }]} accessibilityLabel="Unlock with fingerprint">
          <Ionicons name="finger-print" size={30} color={c.onPill} />
          <Text style={[s.fingerText, { color: c.onPill }]}>Touch to unlock</Text>
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  page: { ...StyleSheet.absoluteFillObject, zIndex: 100, elevation: 100 },
  title: { marginTop: 20, fontSize: 38, lineHeight: 41, fontWeight: '600', letterSpacing: -1 },
  sub: { fontSize: 15, marginTop: 6 },
  finger: {
    marginTop: 24,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 28,
  },
  fingerText: { fontSize: 15, fontWeight: '600' },
});
