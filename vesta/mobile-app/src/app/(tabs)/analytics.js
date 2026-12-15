// (tabs)/analytics.js — summary statistics: most-missed items as bubbles, last activity,
// an orange card with the violations-per-day line, top cameras, and alert performance.
import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { Card, CardTitle, Header, InfoRow, Screen, ViolationRow, ui } from '../../components/ui';
import { countByCamera, countByDay, countByType, useViolations } from '../../lib/data';
import { colors, heroGradient, typeItem, themedStyles } from '../../theme';

const PERIODS = [
  { label: 'This week', days: 7, before: 'last week' },
  { label: 'This month', days: 30, before: 'last month' },
];
const pct = (x) => `${Math.round(x * 100)}%`;

// Up to three overlapping circles, sized by share (area ∝ share), clipped by the card
function Bubbles({ top }) {
  const spots = [
    { left: '20%', top: 0, color: colors.accent, text: colors.onAccent },
    { left: '-6%', top: 125, color: colors.accentMid, text: colors.onAccent },
    { left: '62%', top: 120, color: colors.accentSoft, text: colors.accentText },
  ];
  const biggest = top[0]?.share || 1;
  return (
    <View style={{ height: 250, marginHorizontal: -16, marginBottom: -16, overflow: 'hidden' }}>
      {top.slice(0, 3).map((t, i) => {
        const size = Math.max(90, 200 * Math.sqrt(t.share / biggest)) * (i === 0 ? 1.1 : 0.85);
        return (
          <View
            key={t.type}
            style={[s.bubble, { width: size, height: size, borderRadius: size / 2, backgroundColor: spots[i].color, left: spots[i].left, top: spots[i].top, zIndex: i === 0 ? 0 : 1 }]}
          >
            <Text style={[s.bubbleNum, { color: spots[i].text }]}>{pct(t.share)}</Text>
            <Text style={{ color: spots[i].text, fontSize: 13 }}>{typeItem(t.type)?.label ?? t.type}</Text>
          </View>
        );
      })}
    </View>
  );
}

// Smooth white line through the daily counts (Catmull-Rom → cubic Bézier), dot on the last point
function LineChart({ values, width, height }) {
  if (!width || values.length < 2) return <View style={{ height }} />;
  const max = Math.max(1, ...values);
  const pad = 10;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * width, pad + (1 - v / max) * (height - pad * 2)]);
  let d = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C ${c1[0]} ${c1[1]}, ${c2[0]} ${c2[1]}, ${p2[0]} ${p2[1]}`;
  }
  const last = pts[pts.length - 1];
  return (
    <Svg width={width} height={height}>
      <Path d={d} stroke={colors.onAccent} strokeWidth={3} fill="none" strokeLinecap="round" />
      <Circle cx={last[0] - 6} cy={last[1]} r={6} fill={colors.onAccent} />
    </Svg>
  );
}

function Bar({ label, share }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
        <Text style={{ color: colors.text, fontSize: 15 }}>{label}</Text>
        <Text style={{ color: colors.text, fontSize: 15 }}>{pct(share)}</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        <View style={[s.fill, { flex: Math.max(share, 0.02) }]} />
        <View style={[s.track, { flex: Math.max(1 - share, 0.02) }]} />
      </View>
    </View>
  );
}

export default function Analytics() {
  const [period, setPeriod] = useState(PERIODS[1]);
  const [chartWidth, setChartWidth] = useState(0);
  // load twice the period so the card can compare with the period before
  const { list: both, loading, refresh } = useViolations(period.days * 2);
  const days = countByDay(both, period.days * 2).slice(period.days);
  const start = days[0].day;
  const list = both.filter((v) => v.time >= start);
  const before = both.length - list.length;
  const change = before ? Math.round(((list.length - before) / before) * 100) : null;

  const byType = countByType(list);
  const byCamera = countByCamera(list);
  const latencies = list.map((v) => v.alertLatency).filter((x) => x != null);
  const avgLatency = latencies.length ? latencies.reduce((a, b) => a + b, 0) / latencies.length : null;
  const buzzerOk = list.length ? list.filter((v) => v.buzzerStatus === 'ok').length / list.length : null;
  const withPush = list.filter((v) => v.pushStatus);
  const pushOk = withPush.length ? withPush.filter((v) => v.pushStatus === 'sent').length / withPush.length : null;
  const reviewed = list.length ? list.filter((v) => v.reviewedAt).length / list.length : null;

  // five evenly spaced date labels under the line
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => days[Math.round(f * (days.length - 1))].day);

  const switchPeriod = () => setPeriod(period === PERIODS[0] ? PERIODS[1] : PERIODS[0]);

  return (
    <Screen refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} />}>
      <Header
        title="Analytics"
        right={
          <Pressable onPress={switchPeriod} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} hitSlop={8}>
            <Text style={{ fontSize: 13, color: colors.text }}>{period.label}</Text>
            <Ionicons name="calendar-outline" size={16} color={colors.text} />
          </Pressable>
        }
      />

      <Card style={{ overflow: 'hidden' }}>
        <CardTitle right={<Ionicons name="arrow-up-outline" size={20} color={colors.onAccent} style={{ transform: [{ rotate: '45deg' }] }} />}>
          Most missed items
        </CardTitle>
        {byType.length ? (
          <Bubbles top={byType} />
        ) : (
          <Text style={[ui.muted, { paddingVertical: 20 }]}>No violations {period.label.toLowerCase()}.</Text>
        )}
      </Card>

      <Card>
        <CardTitle
          right={
            <Pressable onPress={() => router.navigate('/events')}>
              <Text style={{ fontSize: 13, color: colors.text }}>See all</Text>
            </Pressable>
          }
        >
          Last activity
        </CardTitle>
        {list.slice(0, 3).map((v, i, a) => (
          <ViolationRow key={v.id} v={v} last={i === a.length - 1} />
        ))}
        {list.length === 0 && !loading ? <Text style={ui.muted}>Nothing yet.</Text> : null}
      </Card>

      <LinearGradient colors={heroGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.hero}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ fontSize: 18, color: colors.onAccent }}>Total violations</Text>
          <Ionicons name="arrow-up-outline" size={20} color={colors.onAccent} style={{ transform: [{ rotate: '45deg' }] }} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, marginBottom: 6 }}>
          <Text style={s.heroNum}>{list.length.toLocaleString()}</Text>
          <Text style={{ fontSize: 12, color: colors.onAccent, opacity: 0.75 }}>
            {change == null ? `no data ${period.before}` : `${change > 0 ? '+' : ''}${change}% vs ${period.before}`}
          </Text>
        </View>
        <View onLayout={(e) => setChartWidth(e.nativeEvent.layout.width)}>
          <LineChart values={days.map((d) => d.total)} width={chartWidth} height={120} />
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 }}>
          {ticks.map((d, i) => (
            <Text key={i} style={{ fontSize: 12, color: colors.text }}>
              {d.toLocaleDateString([], { day: 'numeric', month: 'short' })}
            </Text>
          ))}
        </View>
      </LinearGradient>

      {byCamera.length ? (
        <Card>
          <CardTitle>Violations by camera</CardTitle>
          {byCamera.slice(0, 4).map((c) => (
            <Bar key={c.camera} label={c.camera} share={c.share} />
          ))}
        </Card>
      ) : null}

      {byType.length ? (
        <Card>
          <CardTitle>All PPE items</CardTitle>
          {byType.map((t) => (
            <Bar key={t.type} label={typeItem(t.type)?.label ?? t.type} share={t.share} />
          ))}
        </Card>
      ) : null}

      <Card>
        <CardTitle>Alerts</CardTitle>
        <InfoRow label="Average alert time" value={avgLatency != null ? `${avgLatency.toFixed(1)} s` : '–'} />
        <InfoRow label="Buzzer rang" value={buzzerOk != null ? pct(buzzerOk) : '–'} />
        <InfoRow label="Push notification sent" value={pushOk != null ? pct(pushOk) : '–'} />
        <InfoRow label="Reviewed" value={reviewed != null ? pct(reviewed) : '–'} />
      </Card>
    </Screen>
  );
}

const s = themedStyles(() => ({
  bubble: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  bubbleNum: { fontSize: 24, fontWeight: '500' },
  hero: { borderRadius: 26, padding: 18, marginBottom: 12 },
  heroNum: { fontSize: 46, fontWeight: '500', color: colors.onAccent, letterSpacing: -1 },
  track: { height: 18, borderRadius: 9, backgroundColor: colors.track },
  fill: { height: 18, borderRadius: 9, backgroundColor: colors.accent },
}));
