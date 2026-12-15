// Splash.js — the loading screen: yellow page (also when the app is in dark mode), with the
// Midnight (#252C37) VESTA logo, name and full name in the centre and three pulsing dots.
// When loading is done, _layout.js swaps it for the login page (or Home if already signed in).
import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { MIDNIGHT, SUNBURST } from '../theme';
import { Logo } from './brand';


function Dot({ delay }) {
  const fade = useRef(new Animated.Value(0.3)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(fade, { toValue: 1, duration: 350, useNativeDriver: true }),
        Animated.timing(fade, { toValue: 0.3, duration: 350, useNativeDriver: true }),
        Animated.delay(600 - delay),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [delay, fade]);
  return <Animated.View style={[s.dot, { opacity: fade }]} />;
}

export default function Splash() {
  return (
    <View style={s.page}>
      <Logo size={120} badge={MIDNIGHT} mark={SUNBURST} />
      <Text style={s.brand}>VESTA</Text>
      <Text style={s.name}>Vision-based Equipment Safety{'\n'}Tracking and Alerting</Text>
      <View style={s.dots}>
        <Dot delay={0} />
        <Dot delay={200} />
        <Dot delay={400} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: SUNBURST, alignItems: 'center', justifyContent: 'center', padding: 24 },
  brand: { marginTop: 22, fontSize: 36, fontWeight: '700', letterSpacing: 4, color: MIDNIGHT },
  name: { marginTop: 8, fontSize: 16, lineHeight: 22, textAlign: 'center', color: MIDNIGHT },
  dots: { flexDirection: 'row', gap: 8, marginTop: 28 },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: MIDNIGHT },
});
