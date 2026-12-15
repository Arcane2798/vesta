// (tabs)/index.js — Home: who is signed in, an orange "violations this week" card with day bars,
// four number tiles, and the detector status.
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Avatar, Screen, StatusStrip, ui } from '../../components/ui';
import { countByDay, daysAgo, useSystemStatus, useViolations } from '../../lib/data';
import { useProfile } from '../../lib/profile';
import { colors, heroGradient, themedStyles } from '../../theme';

function WeekCard({ list, lastWeek }) {
  const days = countByDay(list, 7);
  const max = Math.max(1, ...days.map((d) => d.total));
  const change = lastWeek ? Math.round(((list.length - lastWeek) / lastWeek) * 100) : null;
  return (
    <LinearGradient colors={heroGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.hero}>
      <View style={s.heroTop}>
        <Text style={s.heroTitle}>Violations</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={{ fontSize: 13, color: colors.onAccent }}>This week</Text>
          <Ionicons name="calendar-outline" size={16} color={colors.onAccent} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
        <Text style={s.heroNum}>{list.length}</Text>
        <Text style={{ fontSize: 12, color: colors.onAccent, opacity: 0.75 }}>
          {change == null ? 'no data last week' : `${change > 0 ? '+' : ''}${change}% vs last week`}
        </Text>
      </View>
      <View style={s.bars}>
        {days.map((d, i) => (
          <View key={i} style={s.barCol}>
            {/* inner box = bar area only, so the % height doesn't count the day label */}
            <View style={{ flex: 1, width: '100%', justifyContent: 'flex-end' }}>
              <View style={[s.bar, { height: `${Math.max(18, (d.total / max) * 100)}%` }]} />
            </View>
            <Text style={s.barLabel}>{d.day.toLocaleDateString([], { weekday: 'short' }).slice(0, 3)}</Text>
          </View>
        ))}
      </View>
    </LinearGradient>
  );
}

// Big number + ↗ + two-line label, like the reference's tiles
function Tile({ value, label, onPress }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.tile, pressed && { opacity: 0.7 }]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={s.tileNum}>{value}</Text>
        <Ionicons name="arrow-up-outline" size={20} color={colors.text} style={{ transform: [{ rotate: '45deg' }] }} />
      </View>
      <Text style={s.tileLabel}>{label}</Text>
    </Pressable>
  );
}

export default function Home() {
  const { list: twoWeeks, loading, refresh } = useViolations(14);
  const status = useSystemStatus();
  const profile = useProfile();

  const weekStart = daysAgo(6);
  const week = twoWeeks.filter((v) => v.time >= weekStart);
  const lastWeek = twoWeeks.length - week.length;
  const today = week.filter((v) => v.time >= daysAgo(0)).length;
  const notReviewed = week.filter((v) => !v.reviewedAt).length;
  const buzzerFailed = week.filter((v) => v.buzzerStatus && v.buzzerStatus !== 'ok').length;
  const pushFailed = week.filter((v) => v.pushStatus === 'failed').length;
  const toEvents = () => router.navigate('/events');

  return (
    <Screen refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} />}>
      <View style={s.top}>
        <Pressable onPress={() => router.navigate('/settings')} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Avatar url={profile?.avatarUrl} size={46} />
          <View>
            <Text style={s.hello}>{profile?.name || '…'}</Text>
            <Text style={ui.muted}>Safety officer</Text>
          </View>
        </Pressable>
        <Pressable onPress={toEvents} style={s.bell} accessibilityLabel="Open events">
          <Ionicons name="notifications-outline" size={22} color={colors.text} />
          {notReviewed > 0 ? <View style={s.bellDot} /> : null}
        </Pressable>
      </View>

      <WeekCard list={week} lastWeek={lastWeek} />

      <View style={s.tiles}>
        <Tile value={notReviewed} label={'violations not\nreviewed'} onPress={toEvents} />
        <Tile value={today} label={'violations\ntoday'} onPress={toEvents} />
      </View>
      <View style={s.tiles}>
        <Tile value={buzzerFailed} label={'buzzer alerts\nfailed'} onPress={() => router.navigate('/test')} />
        <Tile value={pushFailed} label={'push alerts\nfailed'} onPress={() => router.navigate('/test')} />
      </View>

      <StatusStrip status={status} />
    </Screen>
  );
}

const s = themedStyles(() => ({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  hello: { fontSize: 16, fontWeight: '500', color: colors.text },
  bell: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  bellDot: { position: 'absolute', top: 12, right: 14, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },

  hero: { borderRadius: 26, padding: 18, marginBottom: 12 },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroTitle: { fontSize: 18, fontWeight: '400', color: colors.onAccent },
  heroNum: { fontSize: 46, fontWeight: '500', color: colors.onAccent, letterSpacing: -1 },
  bars: { flexDirection: 'row', height: 160, gap: 10, marginTop: 6 },
  barCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 8 },
  bar: { width: '100%', borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.55)' },
  barLabel: { fontSize: 12, color: colors.onAccent },

  tiles: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  tile: { flex: 1, backgroundColor: colors.card, borderRadius: 24, padding: 16, minHeight: 130, justifyContent: 'space-between' },
  tileNum: { fontSize: 40, fontWeight: '400', color: colors.text },
  tileLabel: { fontSize: 14, color: colors.text, lineHeight: 19 },
}));
