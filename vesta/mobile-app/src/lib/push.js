// push.js — phone notifications.
// After login the app asks for permission, gets this phone's Expo push token and saves it
// in the Supabase table push_tokens. The detection program (Backend/vesta_supabase.py)
// sends every new violation to all saved tokens through Expo's push service.
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { supabase } from './supabase';
import { colors } from '../theme';

// Show the notification even when the app is open
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

let currentToken = null;

// Returns { token } or { error } — never throws, so login is never blocked by notifications
export async function registerForPush() {
  try {
    if (Platform.OS === 'android') {
      // "alerts" must match channelId in vesta_supabase.py
      await Notifications.setNotificationChannelAsync('alerts', {
        name: 'PPE violation alerts',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 400, 200, 400],
        lightColor: colors.accent,
        sound: 'default',
      });
    }

    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') ({ status } = await Notifications.requestPermissionsAsync());
    if (status !== 'granted') return { error: 'Notification permission was not given.' };

    const projectId = Constants?.expoConfig?.extra?.eas?.projectId ?? Constants?.easConfig?.projectId;
    if (!projectId) return { error: 'EAS project ID missing from app.json.' };

    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    const { error } = await supabase.from('push_tokens').upsert({ token }, { onConflict: 'token' });
    if (error) return { error: `Could not save the token: ${error.message}` };

    currentToken = token;
    return { token };
  } catch (e) {
    return { error: String(e?.message ?? e) };
  }
}

// Called before logging out, so this phone stops getting alerts
export async function unregisterPush() {
  if (!currentToken) return;
  await supabase.from('push_tokens').delete().eq('token', currentToken);
  currentToken = null;
}

// Sends a test notification to this phone only (through Expo's push service)
export async function sendTestPush() {
  if (!currentToken) {
    const r = await registerForPush();
    if (r.error) throw new Error(r.error);
  }
  const res = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      to: currentToken,
      title: 'VESTA test',
      body: 'Notifications are working on this phone.',
      sound: 'default',
      channelId: 'alerts',
    }),
  });
  const json = await res.json();
  const ticket = json?.data;
  if (!res.ok || ticket?.status === 'error') throw new Error(ticket?.message ?? 'Push service error');
}
