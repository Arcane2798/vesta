// auth.js — keeps track of who is logged in, for every screen.
import { createContext, createElement, useContext, useEffect, useState } from 'react';
import { supabase } from './supabase';

const AuthContext = createContext({ session: null, checking: true });

export function AuthProvider({ children }) {
  const [state, setState] = useState({ session: null, checking: true });

  useEffect(() => {
    // Called now (from the saved login) and on every login / logout
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setState({ session, checking: false });
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return createElement(AuthContext.Provider, { value: state }, children);
}

export const useAuth = () => useContext(AuthContext);
