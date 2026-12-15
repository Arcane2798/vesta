// event/[id].js — one violation: photo, item, camera, time, both alert tiers, Mark as reviewed.
// Opened from a list or by tapping a push notification.
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Image, StyleSheet, Text, View } from 'react-native';
import { Button, Card, CardTitle, InfoRow, Screen, TypeBadge, ui } from '../../components/ui';
import { setReviewed, useSnapshotUrl, useViolation } from '../../lib/data';
import { colors, themedStyles } from '../../theme';

export default function ViolationDetail() {
  const { id } = useLocalSearchParams();
  const { violation: v, error, reload } = useViolation(id);
  const url = useSnapshotUrl(v?.snapshotPath);
  const [busy, setBusy] = useState(false);

  if (error) return <Text style={{ color: colors.bad, padding: 16 }}>{error}</Text>;
  if (!v) return <ActivityIndicator style={{ marginTop: 40 }} color={colors.accent} />;

  async function toggleReviewed() {
    setBusy(true);
    try {
      await setReviewed(v.id, !v.reviewedAt);
      await reload();
    } catch (e) {
      Alert.alert("Couldn't update", e.message);
    }
    setBusy(false);
  }

  const push =
    v.pushStatus === 'sent' ? ['Sent', colors.good] : v.pushStatus === 'failed' ? ['Failed', colors.bad] : ['–', colors.muted];

  return (
    <Screen tabs={false}>
      {url ? (
        <Image source={{ uri: url }} style={s.photo} resizeMode="cover" />
      ) : (
        <View style={[s.photo, { alignItems: 'center', justifyContent: 'center' }]}>
          <Ionicons name="image-outline" size={28} color={colors.muted} />
          <Text style={ui.muted}>{v.snapshotPath ? 'Loading photo…' : 'No photo saved'}</Text>
        </View>
      )}

      <Card>
        <TypeBadge type={v.type} />
        <Text style={s.camera}>{v.camera}</Text>
        <Text style={ui.muted}>{v.time.toLocaleString([], { dateStyle: 'medium', timeStyle: 'medium' })}</Text>
        <View style={{ height: 8 }} />
        <InfoRow label="Confidence" value={v.confidence.toFixed(2)} />
        <InfoRow label="Alert time" value={v.alertLatency != null ? `${v.alertLatency.toFixed(1)} s` : '–'} />
      </Card>

      <Card>
        <CardTitle>Alerts</CardTitle>
        <InfoRow
          label="Tier 1 · On-site buzzer"
          value={v.buzzerStatus === 'ok' ? 'Rang' : 'Failed'}
          color={v.buzzerStatus === 'ok' ? colors.good : colors.bad}
        />
        <InfoRow label="Tier 2 · Push notification" value={push[0]} color={push[1]} />
      </Card>

      {v.reviewedAt ? (
        <Text style={[ui.muted, { textAlign: 'center', marginBottom: 10 }]}>
          Reviewed {v.reviewedAt.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
        </Text>
      ) : null}
      <Button
        title={v.reviewedAt ? 'Mark as not reviewed' : 'Mark as reviewed'}
        icon={v.reviewedAt ? 'arrow-undo-outline' : 'checkmark'}
        variant={v.reviewedAt ? 'soft' : 'primary'}
        busy={busy}
        onPress={toggleReviewed}
      />
    </Screen>
  );
}

const s = themedStyles(() => ({
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: 22, backgroundColor: colors.photo, marginBottom: 12 },
  camera: { fontSize: 20, fontWeight: '600', color: colors.text, marginTop: 8 },
}));
