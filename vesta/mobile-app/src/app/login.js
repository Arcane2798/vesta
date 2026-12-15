// login.js — email + password sign-in (same accounts as the web dashboard).
// Page with yellow waves (light or dark, following the phone); no sign-up, because only listed members can use VESTA.
import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { CornerWave, Logo, ThinBottomWave } from '../components/brand';
import { useLock } from '../lib/lock';
import { supabase } from '../lib/supabase';
import { colors, themedStyles } from '../theme';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { markUnlocked } = useLock();

  async function signIn() {
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setError('');
    setBusy(true);
    markUnlocked(); // the password counts as unlocking, so no fingerprint right after
    const { error: e } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (e) setError('Wrong email or password. Try again.');
    // On success the root layout notices the login and shows the tabs
  }

  return (
    <KeyboardAvoidingView style={s.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <CornerWave width={210} height={160} />
      <ThinBottomWave height={110} />
      {/* ScrollView so short phones (or an open keyboard) can still reach the button */}
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        <View style={s.brand}>
          <Logo size={44} />
          <Text style={s.brandName}>VESTA</Text>
        </View>

        <Text style={s.title}>Hello!{'\n'}Welcome back</Text>
        <Text style={s.sub}>Sign in to see your site's alerts</Text>

        <Text style={s.label}>Email</Text>
        <TextInput
          style={s.input}
          value={email}
          onChangeText={(v) => {
            setEmail(v);
            setError('');
          }}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          placeholder="name@company.com"
          placeholderTextColor={colors.placeholder}
        />

        <Text style={s.label}>Password</Text>
        <View style={s.passwordRow}>
          <TextInput
            style={s.passwordInput}
            value={password}
            onChangeText={(v) => {
              setPassword(v);
              setError('');
            }}
            secureTextEntry={!showPassword}
            autoComplete="password"
            placeholder="••••••••"
            placeholderTextColor={colors.placeholder}
            onSubmitEditing={signIn}
          />
          <Pressable
            onPress={() => setShowPassword((v) => !v)}
            hitSlop={10}
            accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
          >
            <Ionicons name={showPassword ? 'eye-outline' : 'eye-off-outline'} size={20} color={colors.placeholder} />
          </Pressable>
        </View>

        {error ? <Text style={s.error}>{error}</Text> : null}

        <Pressable
          style={({ pressed }) => [s.button, (busy || pressed) && { opacity: 0.8 }]}
          onPress={signIn}
          disabled={busy}
        >
          {busy ? <ActivityIndicator color={colors.onAccent} /> : <Text style={s.buttonText}>Sign in</Text>}
        </Pressable>

        <View style={s.noteRow}>
          <Ionicons name="lock-closed-outline" size={13} color={colors.muted} />
          <Text style={s.note}>Authorised safety personnel only.</Text>
        </View>
        <Text style={[s.note, { textAlign: 'center' }]}>Ask your administrator for access.</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = themedStyles(() => ({
  page: { flex: 1, backgroundColor: colors.bg },
  // bottom padding keeps the note clear of the bottom wave
  scroll: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 28, paddingTop: 90, paddingBottom: 130 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandName: { fontSize: 22, fontWeight: '700', color: colors.text, letterSpacing: 1.5 },
  title: { marginTop: 28, fontSize: 28, fontWeight: '700', color: colors.text, lineHeight: 36 },
  sub: { marginTop: 6, fontSize: 14, color: colors.muted },
  label: { marginTop: 20, marginBottom: 8, fontSize: 14, fontWeight: '600', color: colors.text },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.text,
  },
  passwordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
  },
  passwordInput: { flex: 1, paddingVertical: 12, fontSize: 15, color: colors.text },
  error: { marginTop: 10, color: colors.bad, fontSize: 13 },
  button: {
    marginTop: 26,
    backgroundColor: colors.accent,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
  },
  buttonText: { color: colors.onAccent, fontWeight: '600', fontSize: 16 },
  noteRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, marginTop: 18 },
  note: { fontSize: 12, color: colors.muted, lineHeight: 18 },
}));
