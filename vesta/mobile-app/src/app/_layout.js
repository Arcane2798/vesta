// _layout.js — the frame around every screen.
// Logged out -> only the login screen. Logged in -> the tabs and the event detail.
// Also: registers this phone for notifications, and opens the right event when one is tapped.
import * as Notifications from 'expo-notifications';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import LockScreen from '../components/LockScreen';
import Splash from '../components/Splash';
import { AppearanceProvider, useAppearance } from '../lib/appearance';
import { AuthProvider, useAuth } from '../lib/auth';
import { LockProvider, useLock } from '../lib/lock';
import { ProfileProvider } from '../lib/profile';
import { registerForPush } from '../lib/push';
import { colors, scheme } from '../theme';

function openFromNotification(response) {
  const id = response?.notification?.request?.content?.data?.violationId;
  if (id) router.push(`/event/${id}`);
}

function RootStack() {
  const { session, checking } = useAuth();
  const lock = useLock();
  const loggedIn = Boolean(session);
  // Light/dark: AppearanceProvider swaps the palette in theme.js (the Settings switch, or the
  // phone's setting); the `key` on <Stack> below then redraws every screen in the new colours.
  const appearance = useAppearance();
  const barStyle = scheme === 'dark' ? 'light' : 'dark'; // status-bar icons
  // Keep the splash up for at least 2 s so it doesn't just flash past
  const [minTimeDone, setMinTimeDone] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setMinTimeDone(true), 2000);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!loggedIn) return;
    registerForPush(); // the result is shown on the Settings tab

    // App opened by tapping a notification while it was closed
    const last = Notifications.getLastNotificationResponse();
    if (last) openFromNotification(last);
    // Notification tapped while the app is running
    const sub = Notifications.addNotificationResponseReceivedListener(openFromNotification);
    return () => sub.remove();
  }, [loggedIn]);

  if (checking || !minTimeDone || !lock.ready || !appearance.ready) {
    return (
      <>
        <StatusBar style="dark" />
        <Splash />
      </>
    );
  }

  return (
    <>
    <StatusBar style={barStyle} />
    <Stack
      key={scheme}
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.text,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Protected guard={loggedIn}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="event/[id]" options={{ title: 'Violation' }} />
        <Stack.Screen name="rules" options={{ title: 'Detection rules' }} />
      </Stack.Protected>
      <Stack.Protected guard={!loggedIn}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
    {/* Fingerprint lock sits on top of everything, so the screen underneath keeps its place */}
    {loggedIn && lock.locked ? <LockScreen /> : null}
    </>
  );
}

export default function RootLayout() {
  return (
    <AppearanceProvider>
      <AuthProvider>
        <LockProvider>
          <ProfileProvider>
            <RootStack />
          </ProfileProvider>
        </LockProvider>
      </AuthProvider>
    </AppearanceProvider>
  );
}
