/**
 * Supabase project for the social features (profiles, friends, chats, streaks, AI coach).
 *
 * Fill these two values with your project's (Supabase › Project Settings › API):
 * the URL and the publishable/anon key. Both are public by design: what protects
 * the data is the row level security in `supabase/schema.sql`, not the key.
 * They can also come from the environment (EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_KEY).
 *
 * Without them the app works exactly as before, fully offline; the Social tab
 * explains that it isn't set up.
 */
const URL = 'https://wxritvwtgkozyvwhdzxo.supabase.co';
const KEY = 'sb_publishable_fsev8FghGd0XkWyGMeR14A_vDCofKHD';

export const SUPABASE_URL = (process.env.EXPO_PUBLIC_SUPABASE_URL || URL).trim().replace(/\/+$/, '');
export const SUPABASE_KEY = (process.env.EXPO_PUBLIC_SUPABASE_KEY || KEY).trim();

export const socialConfigured = /^https?:\/\/.+/.test(SUPABASE_URL) && SUPABASE_KEY.length > 20;
