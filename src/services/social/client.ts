import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import { SUPABASE_KEY, SUPABASE_URL, socialConfigured } from './config';

let client: SupabaseClient | null = null;

/** One Supabase client for the app. The session (one anonymous account per device) is kept in AsyncStorage. */
export function supa(): SupabaseClient {
  if (!socialConfigured) throw new Error('Social no está configurado en esta versión de la app.');
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: {
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    });
    if (Platform.OS !== 'web') {
      // Refresh tokens only while the app is in the foreground.
      AppState.addEventListener('change', (s) => {
        if (s === 'active') void client?.auth.startAutoRefresh();
        else void client?.auth.stopAutoRefresh();
      });
    }
  }
  return client;
}

/** Turns Supabase/network errors into a short Spanish sentence for the UI. */
export function socialError(e: unknown): Error {
  const raw = e && typeof e === 'object' && 'message' in e ? String((e as { message: unknown }).message) : String(e);
  if (/Failed to fetch|Network request failed|NetworkError|fetch failed/i.test(raw)) return new Error('Sin conexión. Las funciones sociales necesitan internet; el resto de la app sigue funcionando.');
  if (/Anonymous sign-ins are disabled/i.test(raw)) return new Error('El servidor no permite crear perfiles todavía: activa «Anonymous sign-ins» en Supabase › Authentication › Sign In / Providers.');
  if (/rate limit/i.test(raw)) return new Error('Demasiados intentos seguidos. Espera unos minutos y vuelve a probar.');
  if (/JWT|session/i.test(raw) && !/Primero/.test(raw)) return new Error('La sesión ha caducado. Vuelve a abrir la pestaña Social.');
  return new Error(raw || 'Algo ha fallado en el servidor.');
}
