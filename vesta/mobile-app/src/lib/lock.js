// lock.js — fingerprint lock. Asks for a fingerprint when the app opens, and again when it
// comes back after being in the background for a while. The phone's PIN works as a backup.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LocalAuthentication from 'expo-local-authentication';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

const KEY = 'vesta.fingerprintLock'; // saved on this phone only
const RELOCK_AFTER_MS = 30 * 1000; // short trips away (e.g. picking a photo) don't relock

const LockContext = createContext(null);

// Can this phone do it? (has a sensor and at least one fingerprint saved)
async function fingerprintReady() {
  const [hardware, enrolled] = await Promise.all([
    LocalAuthentication.hasHardwareAsync(),
    LocalAuthentication.isEnrolledAsync(),
  ]);
  return hardware && enrolled;
}

export async function scanFingerprint(promptMessage = 'Unlock VESTA') {
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage,
    cancelLabel: 'Cancel',
    disableDeviceFallback: false, // allow the phone PIN/pattern if the finger isn't read
  });
  return result.success;
}

export function LockProvider({ children }) {
  const [enabled, setEnabled] = useState(true); // on by default
  const [available, setAvailable] = useState(false);
  const [locked, setLocked] = useState(true); // start locked until we know
  const [ready, setReady] = useState(false);
  const leftAt = useRef(null);

  // Read the saved choice and check the phone once at start
  useEffect(() => {
    (async () => {
      const [saved, ok] = await Promise.all([AsyncStorage.getItem(KEY), fingerprintReady()]);
      const on = saved !== 'off';
      setEnabled(on);
      setAvailable(ok);
      setLocked(on && ok);
      setReady(true);
    })();
  }, []);

  // Lock again after the app has been away for a while
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') leftAt.current = Date.now();
      if (state === 'active' && leftAt.current) {
        const away = Date.now() - leftAt.current;
        leftAt.current = null;
        if (enabled && available && away >= RELOCK_AFTER_MS) setLocked(true);
      }
    });
    return () => sub.remove();
  }, [enabled, available]);

  const unlock = useCallback(async () => {
    if (await scanFingerprint()) setLocked(false);
  }, []);

  // A password login just happened, so don't ask for the finger on top of it
  const markUnlocked = useCallback(() => setLocked(false), []);

  // Turning the lock off needs a fingerprint too, so someone else can't just switch it off
  const setLockEnabled = useCallback(async (on) => {
    if (!on && !(await scanFingerprint('Confirm to turn off the fingerprint lock'))) return false;
    await AsyncStorage.setItem(KEY, on ? 'on' : 'off');
    setEnabled(on);
    return true;
  }, []);

  return (
    <LockContext.Provider value={{ ready, enabled, available, locked, unlock, markUnlocked, setLockEnabled }}>
      {children}
    </LockContext.Provider>
  );
}

export const useLock = () => useContext(LockContext);
