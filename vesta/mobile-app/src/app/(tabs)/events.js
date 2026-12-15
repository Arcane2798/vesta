// (tabs)/events.js — the violation record. A "Filters" button opens a bottom sheet
// (sort, period, PPE item, review state, camera); the list only changes on "Show results".
import { useState } from 'react';
import { Modal, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Card, Header, Screen, ViolationRow, ui } from '../../components/ui';
import { useViolations } from '../../lib/data';
import { colors, ITEMS, themedStyles } from '../../theme';

const SORTS = [
  { label: 'Newest first', value: 'new' },
  { label: 'Oldest first', value: 'old' },
];
const PERIODS = [
  { label: 'Today', value: 1 },
  { label: 'Last 7 days', value: 7 },
  { label: 'Last 30 days', value: 30 },
];
const TYPES = [{ label: 'All items', value: null }, ...ITEMS.map((i) => ({ label: `No ${i.label.toLowerCase()}`, value: i.type }))];
const STATES = [
  { label: 'Any', value: null },
  { label: 'New', value: 'new' },
  { label: 'Reviewed', value: 'reviewed' },
];
const DEFAULTS = { sort: 'new', days: 7, type: null, state: null, camera: null };
const SHOW_MAX = 150; // long lists stay smooth on older phones

const labelOf = (options, value) => options.find((o) => o.value === value)?.label ?? '';

export default function Events() {
  const [filters, setFilters] = useState(DEFAULTS);
  const [open, setOpen] = useState(false);
  const { list, loading, error, refresh } = useViolations(filters.days);

  const cameras = [{ label: 'All cameras', value: null }, ...[...new Set(list.map((v) => v.camera).filter(Boolean))].sort().map((c) => ({ label: c, value: c }))];

  let shown = list.filter(
    (v) =>
      (!filters.type || v.type === filters.type) &&
      (!filters.state || (filters.state === 'new' ? !v.reviewedAt : Boolean(v.reviewedAt))) &&
      (!filters.camera || v.camera === filters.camera),
  );
  if (filters.sort === 'old') shown = [...shown].reverse();

  // how many filters differ from the defaults (sort and period not counted as "filters")
  const active = ['type', 'state', 'camera'].filter((k) => filters[k] !== DEFAULTS[k]).length;

  return (
    <Screen refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} />}>
      <Header
        title="Events"
        right={
          <Pressable onPress={() => setOpen(true)} style={styles.filterBtn}>
            <Ionicons name="options-outline" size={18} color={colors.onAccent} />
            <Text style={{ color: colors.onAccent, fontWeight: '600' }}>Filters{active ? ` · ${active}` : ''}</Text>
          </Pressable>
        }
      />

      <Text style={[ui.muted, { marginBottom: 10 }]}>
        {labelOf(PERIODS, filters.days)} · {labelOf(TYPES, filters.type)}
        {filters.state ? ` · ${labelOf(STATES, filters.state)}` : ''}
        {filters.camera ? ` · ${filters.camera}` : ''}
      </Text>

      {error ? <Text style={{ color: colors.bad, marginBottom: 8 }}>Couldn't load data: {error}</Text> : null}

      <Card>
        <Text style={[ui.muted, { marginBottom: 4 }]}>
          {shown.length} violation{shown.length === 1 ? '' : 's'}
          {shown.length > SHOW_MAX ? ` · showing the first ${SHOW_MAX}` : ''}
        </Text>
        {shown.slice(0, SHOW_MAX).map((v, i, a) => (
          <ViolationRow key={v.id} v={v} last={i === a.length - 1} />
        ))}
        {shown.length === 0 && !loading ? <Text style={[ui.muted, { paddingVertical: 12 }]}>No violations match.</Text> : null}
      </Card>

      <Text style={ui.muted}>
        <Text style={{ color: colors.accent }}>●</Text> new · <Text style={{ color: colors.good }}>✓</Text> reviewed
      </Text>

      <FilterSheet
        visible={open}
        current={filters}
        cameras={cameras}
        onClose={() => setOpen(false)}
        onApply={(f) => {
          setFilters(f);
          setOpen(false);
        }}
      />
    </Screen>
  );
}

// The pop-up sheet. It edits its own copy ("draft") so closing it without
// pressing "Show results" leaves the list as it was.
function FilterSheet({ visible, current, cameras, onClose, onApply }) {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState(current);
  const [openSection, setOpenSection] = useState('sort');
  const set = (key) => (value) => setDraft((d) => ({ ...d, [key]: value }));

  const sections = [
    { key: 'sort', title: 'Sort by', options: SORTS },
    { key: 'days', title: 'Period', options: PERIODS },
    { key: 'type', title: 'PPE item', options: TYPES },
    { key: 'state', title: 'Status', options: STATES },
    { key: 'camera', title: 'Camera', options: cameras },
  ];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onShow={() => setDraft(current)}
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.grabber} />
        <View style={styles.sheetHeader}>
          <Pressable onPress={onClose} hitSlop={10} style={{ width: 60 }}>
            <Ionicons name="close" size={22} color={colors.text} />
          </Pressable>
          <Text style={styles.sheetTitle}>Filters</Text>
          <Pressable onPress={() => setDraft(DEFAULTS)} hitSlop={10} style={{ width: 60, alignItems: 'flex-end' }}>
            <Text style={{ fontSize: 15, color: colors.text }}>Reset</Text>
          </Pressable>
        </View>

        <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ paddingBottom: 8 }}>
          {sections.map((s) => (
            <Section
              key={s.key}
              title={s.title}
              summary={labelOf(s.options, draft[s.key])}
              options={s.options}
              value={draft[s.key]}
              onChange={set(s.key)}
              expanded={openSection === s.key}
              onToggle={() => setOpenSection(openSection === s.key ? null : s.key)}
            />
          ))}
        </ScrollView>

        <Pressable onPress={() => onApply(draft)} style={styles.showBtn}>
          <Text style={{ color: colors.onAccent, fontSize: 16, fontWeight: '600' }}>Show results</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

// One accordion row: title + current choice; tap to show the radio list.
function Section({ title, summary, options, value, onChange, expanded, onToggle }) {
  return (
    <View style={styles.section}>
      <Pressable onPress={onToggle} style={styles.sectionHead}>
        <View style={{ flex: 1 }}>
          <Text style={styles.sectionTitle}>{title}</Text>
          {!expanded ? <Text style={[ui.muted, { marginTop: 2 }]}>{summary}</Text> : null}
        </View>
        <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={20} color={colors.text} />
      </Pressable>
      {expanded
        ? options.map((o) => {
            const on = o.value === value;
            return (
              <Pressable key={o.label} onPress={() => onChange(o.value)} style={styles.option}>
                <Text style={{ flex: 1, fontSize: 16, color: colors.text }}>{o.label}</Text>
                <View style={[styles.radio, on && { borderColor: colors.accent, backgroundColor: colors.accent }]}>
                  {on ? <View style={styles.radioDot} /> : null}
                </View>
              </Pressable>
            );
          })
        : null}
    </View>
  );
}

const styles = themedStyles(() => ({
  filterBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.accent, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18 },
  backdrop: { flex: 1, backgroundColor: colors.backdrop },
  sheet: { backgroundColor: colors.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, maxHeight: '88%' },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.line, marginTop: 8 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.line },
  sheetTitle: { fontSize: 18, fontWeight: '600', color: colors.text },
  section: { borderBottomWidth: 1, borderBottomColor: colors.line, paddingHorizontal: 20 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', paddingVertical: 16 },
  sectionTitle: { fontSize: 17, fontWeight: '600', color: colors.text },
  option: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  radio: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: colors.muted, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.onAccent },
  showBtn: { backgroundColor: colors.accent, marginHorizontal: 16, marginTop: 12, paddingVertical: 16, borderRadius: 28, alignItems: 'center' },
}));
