// appearance.js — light or dark mode for the app.
// The app starts in light mode. The Dark mode switch in Settings changes it,
// and the choice is saved on this phone and used every time.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { applyScheme } from '../theme';

const KEY = 'vesta.colorMode'; // 'light' | 'dark' (missing = light)

const AppearanceContext = createContext(null);

export function AppearanceProvider({ children }) {
  const [saved, setSaved] = useState(undefined); // undefined = still reading, null = no choice yet

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((v) => setSaved(v === 'light' || v === 'dark' ? v : null))
      .catch(() => setSaved(null));
  }, []);

  const mode = saved || 'light';
  applyScheme(mode); // swap the palette before any screen below draws

  const setMode = useCallback(async (next) => {
    setSaved(next);
    try {
      await AsyncStorage.setItem(KEY, next);
    } catch {
      // not saved: the switch still works until the app closes
    }
  }, []);

  return (
    <AppearanceContext.Provider value={{ mode, ready: saved !== undefined, setMode }}>
      {children}
    </AppearanceContext.Provider>
  );
}

export const useAppearance = () => useContext(AppearanceContext);
