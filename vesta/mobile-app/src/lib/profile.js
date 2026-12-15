// profile.js — the signed-in member's display name and profile photo.
// Name + photo path live in the Supabase table "profiles"; the photo itself is in the
// private Storage bucket "avatars" as <user id>/avatar-<time>.jpg.
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { createContext, createElement, useCallback, useContext, useEffect, useState } from 'react';
import { useAuth } from './auth';
import { supabase } from './supabase';

const ProfileContext = createContext(null);

// "azhaddanish.27@gmail.com" -> "Azhaddanish" (used until the member sets a name)
function nameFromEmail(email = '') {
  const first = email.split('@')[0].split(/[._\d]/)[0];
  return first ? first[0].toUpperCase() + first.slice(1) : 'there';
}

export function ProfileProvider({ children }) {
  const { session } = useAuth();
  const user = session?.user;
  const [profile, setProfile] = useState({ name: '', avatarUrl: null, avatarPath: null });

  const load = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase.from('profiles').select('*').eq('user_id', user.id).maybeSingle();
    let avatarUrl = null;
    if (data?.avatar_path) {
      const { data: signed } = await supabase.storage.from('avatars').createSignedUrl(data.avatar_path, 60 * 60 * 24);
      avatarUrl = signed?.signedUrl ?? null;
    }
    setProfile({
      name: data?.display_name || nameFromEmail(user.email),
      avatarUrl,
      avatarPath: data?.avatar_path ?? null,
    });
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  // Pick a photo from the gallery, crop it square, shrink it and upload it.
  // Returns false if the member cancelled.
  const changePhoto = useCallback(async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) throw new Error('VESTA needs permission to open your photos.');
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 1,
    });
    if (picked.canceled) return false;

    // 400 x 400 JPEG is plenty for a round avatar and keeps uploads small
    const context = ImageManipulator.manipulate(picked.assets[0].uri);
    context.resize({ width: 400, height: 400 });
    const image = await context.renderAsync();
    const small = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
    const bytes = await (await fetch(small.uri)).arrayBuffer();

    // A new file name each time, so phones never show an old cached photo
    const path = `${user.id}/avatar-${Date.now()}.jpg`;
    const up = await supabase.storage.from('avatars').upload(path, bytes, { contentType: 'image/jpeg' });
    if (up.error) throw up.error;
    const { error } = await supabase
      .from('profiles')
      .upsert({ user_id: user.id, avatar_path: path, updated_at: new Date().toISOString() });
    if (error) throw error;
    if (profile.avatarPath) await supabase.storage.from('avatars').remove([profile.avatarPath]);
    await load();
    return true;
  }, [user, profile.avatarPath, load]);

  const removePhoto = useCallback(async () => {
    if (!profile.avatarPath) return;
    await supabase.storage.from('avatars').remove([profile.avatarPath]);
    const { error } = await supabase
      .from('profiles')
      .upsert({ user_id: user.id, avatar_path: null, updated_at: new Date().toISOString() });
    if (error) throw error;
    await load();
  }, [user, profile.avatarPath, load]);

  const setName = useCallback(
    async (name) => {
      const { error } = await supabase
        .from('profiles')
        .upsert({ user_id: user.id, display_name: name.trim().slice(0, 40) || null, updated_at: new Date().toISOString() });
      if (error) throw error;
      await load();
    },
    [user, load],
  );

  return createElement(
    ProfileContext.Provider,
    { value: { ...profile, email: user?.email ?? '', changePhoto, removePhoto, setName } },
    children,
  );
}

export const useProfile = () => useContext(ProfileContext);
