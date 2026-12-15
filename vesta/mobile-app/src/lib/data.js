// data.js — reads VESTA data from Supabase and keeps it LIVE (Supabase Realtime).
import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';

// Database rows use snake_case; convert once here.
export function toViolation(row) {
  return {
    id: row.id,
    time: new Date(row.time),
    camera: row.camera,
    type: row.type,
    confidence: row.confidence,
    buzzerStatus: row.buzzer_status,
    alertLatency: row.alert_latency,
    snapshotPath: row.snapshot_path,
    pushStatus: row.push_status, // 'sent' | 'failed' | null (older rows)
    reviewedAt: row.reviewed_at ? new Date(row.reviewed_at) : null,
  };
}

// Midnight, n days ago (n = 0 means today)
export function daysAgo(n) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - n);
  return d;
}

let channelCount = 0; // every screen needs its own channel name

// Violations from the last `days` days, newest first. Also returns refresh() for pull-to-refresh.
export function useViolations(days) {
  const [state, setState] = useState({ list: [], loading: true, error: null });

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('violations')
      .select('*')
      .gte('time', daysAgo(days - 1).toISOString())
      .order('time', { ascending: false })
      .limit(2000);
    if (error) setState({ list: [], loading: false, error: error.message });
    else setState({ list: data.map(toViolation), loading: false, error: null });
  }, [days]);

  useEffect(() => {
    load();
    const channel = supabase
      .channel(`violations-${days}-${++channelCount}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'violations' }, load)
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [days, load]);

  return { ...state, refresh: load };
}

// One violation by ID (for the detail screen opened from a notification)
export function useViolation(id) {
  const [violation, setViolation] = useState(null);
  const [error, setError] = useState(null);
  const load = useCallback(async () => {
    if (!id) return;
    const { data, error: e } = await supabase.from('violations').select('*').eq('id', id).maybeSingle();
    if (e) setError(e.message);
    else if (!data) setError('This violation was not found.');
    else setViolation(toViolation(data));
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);
  return { violation, error, reload: load };
}

// The heartbeat written by the detection program every 30 s
export function useSystemStatus() {
  const [status, setStatus] = useState(null);
  useEffect(() => {
    const apply = (row) =>
      setStatus(
        row
          ? { lastSeen: new Date(row.last_seen), camera: row.camera, fps: row.fps, esp32Online: row.esp32_online }
          : null,
      );
    supabase.from('system_status').select('*').eq('id', 1).maybeSingle().then(({ data }) => apply(data));
    const channel = supabase
      .channel(`status-${++channelCount}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'system_status' }, (p) => apply(p.new))
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);
  return status;
}

// Re-render every few seconds so "online" turns "offline" by itself
export function useNow(ms = 5000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

// The detector sends a heartbeat every 30 s, so allow a little more than that
export const isOnline = (status, now) => Boolean(status && now - status.lastSeen.getTime() < 45000);

// A temporary link to the violation photo in the private "snapshots" bucket
export function useSnapshotUrl(path) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!path) return;
    supabase.storage
      .from('snapshots')
      .createSignedUrl(path, 60 * 60)
      .then(({ data }) => setUrl(data?.signedUrl ?? null));
  }, [path]);
  return url;
}

// Alert settings (same table the web dashboard edits)
export async function loadSettings() {
  const { data, error } = await supabase.from('settings').select('*').eq('id', 1).maybeSingle();
  if (error) throw error;
  return data;
}

export async function saveSettings(values) {
  const { error } = await supabase
    .from('settings')
    .update({ ...values, updated_at: new Date().toISOString() })
    .eq('id', 1);
  if (error) throw error;
}

// Small helpers for the screens
export function formatTime(date) {
  const today = daysAgo(0);
  const time = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (date >= today) return `Today ${time}`;
  if (date >= daysAgo(1)) return `Yesterday ${time}`;
  return `${date.toLocaleDateString([], { day: 'numeric', month: 'short' })} ${time}`;
}

// Violations per day for the last `days` days: [{ day, total }]
export function countByDay(list, days) {
  const counts = Array.from({ length: days }, (_, i) => ({ day: daysAgo(days - 1 - i), total: 0 }));
  for (const v of list) {
    for (let k = days - 1; k >= 0; k--) {
      if (v.time >= counts[k].day) {
        counts[k].total += 1;
        break;
      }
    }
  }
  return counts;
}

// How many violations of each type: [{ type, count, share }] largest first
export function countByType(list) {
  const m = {};
  for (const v of list) m[v.type] = (m[v.type] ?? 0) + 1;
  return Object.entries(m)
    .map(([type, count]) => ({ type, count, share: count / list.length }))
    .sort((a, b) => b.count - a.count);
}

// Same, per camera
export function countByCamera(list) {
  const m = {};
  for (const v of list) m[v.camera] = (m[v.camera] ?? 0) + 1;
  return Object.entries(m)
    .map(([camera, count]) => ({ camera, count, share: count / list.length }))
    .sort((a, b) => b.count - a.count);
}

// A supervisor marks a violation as dealt with (or undoes it)
export async function setReviewed(id, reviewed) {
  const { data } = await supabase.auth.getUser();
  const { error } = await supabase
    .from('violations')
    .update(reviewed ? { reviewed_at: new Date().toISOString(), reviewed_by: data.user?.id } : { reviewed_at: null, reviewed_by: null })
    .eq('id', id);
  if (error) throw error;
}

// Test page: ask the detector on the laptop to ring the ESP32 buzzer.
// The app cannot reach the ESP32 itself (it sits on the laptop's private network), so it writes a
// request in the "commands" table; vesta_detect.py picks it up and writes back ok / failed.
// Resolves with the finished command, or rejects after `timeoutMs`.
export async function requestBuzz(timeoutMs = 15000) {
  const { data, error } = await supabase.from('commands').insert({ kind: 'buzz' }).select().single();
  if (error) throw error;
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    await new Promise((r) => setTimeout(r, 1000));
    const { data: row } = await supabase.from('commands').select('*').eq('id', data.id).single();
    if (row && row.status !== 'pending') return row;
  }
  throw new Error('No answer from the detector. Is vesta_detect.py running with alerts on?');
}
