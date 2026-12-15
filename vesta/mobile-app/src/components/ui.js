// ui.js — building blocks shared by the screens (light VESTA theme).
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatTime, isOnline, useNow, useSnapshotUrl } from '../lib/data';
import { colors, typeLabel, themedStyles } from '../theme';

// Page wrapper: grey background, safe top padding, room at the bottom for the floating tab bar
export function Screen({ children, refreshControl, tabs = true }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      // tab pages have no header, so they pad below the status bar; stack pages already have a header
      contentContainerStyle={{ paddingTop: tabs ? insets.top + 12 : 12, paddingHorizontal: 16, paddingBottom: tabs ? 110 : 40 }}
      refreshControl={refreshControl}
    >
      {children}
    </ScrollView>
  );
}

// Big page title with an optional item on the right (e.g. "This week")
export function Header({ title, right }) {
  return (
    <View style={ui.header}>
      <Text style={ui.title}>{title}</Text>
      {right}
    </View>
  );
}

export function Card({ children, style }) {
  return <View style={[ui.card, style]}>{children}</View>;
}

export function CardTitle({ children, right }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
      <Text style={ui.cardTitle}>{children}</Text>
      {right}
    </View>
  );
}

export function Button({ title, onPress, busy, variant = 'primary', icon, style }) {
  const bg = { primary: colors.accent, dark: colors.dark, soft: colors.track, danger: colors.bad }[variant];
  const fg = variant === 'soft' ? colors.muted : variant === 'primary' ? colors.onAccent : colors.onDark;
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      style={({ pressed }) => [ui.button, { backgroundColor: bg }, (pressed || busy) && { opacity: 0.75 }, style]}
    >
      {busy ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {icon ? <Ionicons name={icon} size={16} color={fg} /> : null}
          <Text style={[ui.buttonText, { color: fg }]}>{title}</Text>
        </View>
      )}
    </Pressable>
  );
}

// Row of round filter chips; the selected one is orange
export function Chips({ items, selected, onSelect }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 2 }}>
      {items.map((item) => {
        const on = item.label === selected;
        return (
          <Pressable key={item.label} onPress={() => onSelect(item)} style={[ui.chip, on && { backgroundColor: colors.accent }]}>
            <Text style={{ color: on ? colors.onAccent : colors.muted, fontSize: 13, fontWeight: on ? '600' : '400' }}>{item.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

// Round profile picture, or a person icon on orange until a photo is chosen
export function Avatar({ url, size = 44 }) {
  const box = { width: size, height: size, borderRadius: size / 2 };
  if (url) return <Image source={{ uri: url }} style={[box, ui.avatarRing]} />;
  return (
    <View style={[box, ui.avatarRing, { backgroundColor: colors.accentMid, alignItems: 'center', justifyContent: 'center' }]}>
      <Ionicons name="person" size={size * 0.5} color={colors.accentText} />
    </View>
  );
}

// "Live · CAM-02 Lab · 18 FPS · Buzzer OK"
export function StatusStrip({ status }) {
  const now = useNow();
  const online = isOnline(status, now);
  return (
    <View style={ui.strip}>
      <View style={[ui.dot, { backgroundColor: online ? colors.good : colors.bad }]} />
      <Text style={{ flex: 1, color: colors.text, fontSize: 13 }} numberOfLines={1}>
        {online
          ? `Live · ${status.camera ?? 'Camera'} · ${status.fps ?? '–'} FPS`
          : status
            ? `Detector offline · last seen ${formatTime(status.lastSeen)}`
            : 'Detector has not started yet'}
      </Text>
      {online ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Ionicons name="notifications-outline" size={14} color={status.esp32Online ? colors.good : colors.bad} />
          <Text style={{ fontSize: 12, color: status.esp32Online ? colors.good : colors.bad }}>
            {status.esp32Online ? 'Buzzer OK' : 'No buzzer'}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

export function TypeBadge({ type }) {
  return (
    <View style={ui.badge}>
      <Text style={{ color: colors.accentText, fontSize: 12, fontWeight: '600' }}>{typeLabel(type)}</Text>
    </View>
  );
}

// One violation in a list: photo, item, camera + time, new / reviewed marker
export function ViolationRow({ v, last }) {
  const url = useSnapshotUrl(v.snapshotPath);
  return (
    <Pressable
      onPress={() => router.push(`/event/${v.id}`)}
      style={({ pressed }) => [ui.row, !last && ui.rowLine, pressed && { opacity: 0.6 }]}
    >
      {url ? (
        <Image source={{ uri: url }} style={ui.thumb} />
      ) : (
        <View style={[ui.thumb, { alignItems: 'center', justifyContent: 'center' }]}>
          <Ionicons name="camera-outline" size={18} color={colors.onDark} />
        </View>
      )}
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={ui.rowTitle}>{typeLabel(v.type)}</Text>
        <Text style={ui.muted} numberOfLines={1}>
          {v.camera} · {formatTime(v.time)}
        </Text>
      </View>
      {v.reviewedAt ? (
        <Ionicons name="checkmark-circle" size={18} color={colors.good} />
      ) : (
        <View style={[ui.dot, { backgroundColor: colors.accent, width: 9, height: 9 }]} />
      )}
    </Pressable>
  );
}

// A label on the left, a value on the right
export function InfoRow({ label, value, color = colors.text }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 }}>
      <Text style={ui.muted}>{label}</Text>
      <Text style={{ color, fontSize: 14, fontWeight: '500' }}>{value}</Text>
    </View>
  );
}

export const ui = themedStyles(() => ({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  title: { fontSize: 28, fontWeight: '600', color: colors.text },
  card: { backgroundColor: colors.card, borderRadius: 24, padding: 16, marginBottom: 12 },
  cardTitle: { fontSize: 16, fontWeight: '600', color: colors.text },
  muted: { color: colors.muted, fontSize: 13 },
  button: { borderRadius: 16, paddingVertical: 14, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontWeight: '600', fontSize: 15 },
  chip: { backgroundColor: colors.card, paddingHorizontal: 16, paddingVertical: 9, borderRadius: 20 },
  avatarRing: { borderWidth: 2, borderColor: colors.card },
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.card,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 12,
  },
  dot: { width: 8, height: 8, borderRadius: 5 },
  badge: { alignSelf: 'flex-start', backgroundColor: colors.accentSoft, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  rowLine: { borderBottomWidth: 1, borderBottomColor: colors.line },
  thumb: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.dark },
  rowTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
}));
