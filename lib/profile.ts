import { supabase } from './supabase';

export type Profile = {
  id: string;
  username: string;
  rating: number;
  avatar_url: string | null;
  /** ISO 3166-1 alpha-2 code (needs schema_profiles_v2.sql). */
  country?: string | null;
  /** Hex colour of the avatar circle (needs schema_profiles_v2.sql). */
  avatar_color?: string | null;
};

const BASE_COLUMNS = 'id, username, rating, avatar_url';
const FULL_COLUMNS = `${BASE_COLUMNS}, country, avatar_color`;

/** Avatar colours the player can choose from. The first is the default. */
export const AVATAR_COLORS = ['#D9A441', '#E07A5F', '#81B29A', '#6C8EAD', '#B07BAC', '#F2CC8F', '#7FB069', '#E56B6F'];

export const USERNAME_RULE = '3–20 characters: letters, numbers, dot, dash or underscore.';
export function validateUsername(name: string): string | null {
  const value = name.trim();
  if (value.length < 3 || value.length > 20 || !/^[A-Za-z0-9_.-]+$/.test(value)) return USERNAME_RULE;
  return null;
}

// The country / avatar_color columns only exist after schema_profiles_v2.sql has been run. Ask for
// them, and if the database says they are missing, quietly fall back to the original columns so a
// not-yet-migrated project keeps working.
function isMissingColumn(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === '42703' ||
    error.code === 'PGRST204' ||
    /column .*(country|avatar_color)/i.test(error.message ?? '') ||
    /(country|avatar_color).*does not exist/i.test(error.message ?? '')
  );
}

export async function fetchProfile(userId: string): Promise<Profile | null> {
  let { data, error } = await supabase.from('profiles').select(FULL_COLUMNS).eq('id', userId).single();
  if (isMissingColumn(error)) {
    ({ data, error } = await supabase.from('profiles').select(BASE_COLUMNS).eq('id', userId).single());
  }
  if (error) {
    console.warn('Could not load profile:', error.message);
    return null;
  }
  return data as unknown as Profile;
}

export async function fetchMembers(excludeUserId: string, limit = 30): Promise<Profile[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select(BASE_COLUMNS)
    .neq('id', excludeUserId)
    .order('rating', { ascending: false })
    .limit(limit);

  if (error) {
    console.warn('Could not load members:', error.message);
    return [];
  }
  return data ?? [];
}

// Server-side username search (case-insensitive, substring). Empty query -> top members by rating.
export async function searchMembers(excludeUserId: string, query: string, limit = 30): Promise<Profile[]> {
  const q = query.trim();
  if (!q) return fetchMembers(excludeUserId, limit);

  // Escape ILIKE wildcards so what the user typed is matched literally.
  const escaped = q.replace(/[\\%_]/g, (c) => `\\${c}`);
  const { data, error } = await supabase
    .from('profiles')
    .select(BASE_COLUMNS)
    .neq('id', excludeUserId)
    .ilike('username', `%${escaped}%`)
    .order('rating', { ascending: false })
    .limit(limit);

  if (error) {
    console.warn('Could not search members:', error.message);
    return [];
  }
  return data ?? [];
}

export type ProfilePatch = { username?: string; country?: string | null; avatar_color?: string | null };

/** Saves the player's own profile. Throws an Error with a message that is safe to show. */
export async function updateProfile(userId: string, patch: ProfilePatch): Promise<Profile> {
  const body: Record<string, unknown> = {};
  if (patch.username !== undefined) {
    const problem = validateUsername(patch.username);
    if (problem) throw new Error(problem);
    body.username = patch.username.trim();
  }
  if (patch.country !== undefined) body.country = patch.country;
  if (patch.avatar_color !== undefined) body.avatar_color = patch.avatar_color;

  const { error } = await supabase.from('profiles').update(body).eq('id', userId);
  if (error) {
    if (error.code === '23505' || /profiles_username_key|duplicate key/i.test(error.message)) {
      throw new Error('That username is already taken.');
    }
    if (isMissingColumn(error)) {
      throw new Error('Country and avatar colour need one database step: run supabase/schema_profiles_v2.sql.');
    }
    throw new Error(error.message || 'Could not save your profile.');
  }
  const fresh = await fetchProfile(userId);
  if (!fresh) throw new Error('Saved, but could not reload your profile.');
  return fresh;
}
