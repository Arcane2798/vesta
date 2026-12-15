// supabase.js — connects the app to the VESTA Supabase project.
// The URL and publishable key come from MobileApp/.env (safe to ship in the app:
// the database only lets accounts on the "members" list read anything).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!url || !key) {
  throw new Error('Missing Supabase config: fill in MobileApp/.env');
}

export const supabase = createClient(url, key, {
  auth: {
    storage: AsyncStorage, // stay logged in after the app is closed
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Only refresh the login token while the app is open
AppState.addEventListener('change', (state) => {
  if (state === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});
