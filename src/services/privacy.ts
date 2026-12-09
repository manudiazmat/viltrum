import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { haversine } from '../domain/gps';

/**
 * Privacy zone: an optional point (usually home) stored in the iOS Keychain.
 * When enabled, the start and end of routes inside the radius are hidden on
 * maps, so a screenshot never reveals where the user lives.
 */
const KEY = 'viltrum.privacyZone';

export interface PrivacyZone {
  lat: number;
  lng: number;
}

export async function getPrivacyZone(): Promise<PrivacyZone | null> {
  try {
    const raw = Platform.OS === 'web' ? globalThis.localStorage?.getItem(KEY) : await SecureStore.getItemAsync(KEY);
    return raw ? (JSON.parse(raw) as PrivacyZone) : null;
  } catch {
    return null;
  }
}

export async function setPrivacyZoneHere(): Promise<PrivacyZone> {
  const perm = await Location.requestForegroundPermissionsAsync();
  if (!perm.granted) throw new Error('Sin permiso de ubicación.');
  const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
  const zone = { lat: pos.coords.latitude, lng: pos.coords.longitude };
  const raw = JSON.stringify(zone);
  if (Platform.OS === 'web') globalThis.localStorage?.setItem(KEY, raw);
  else await SecureStore.setItemAsync(KEY, raw, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  return zone;
}

export async function clearPrivacyZone() {
  if (Platform.OS === 'web') globalThis.localStorage?.removeItem(KEY);
  else await SecureStore.deleteItemAsync(KEY);
}

/** Drops leading and trailing points inside the zone. Inner passes are kept (they are part of the route). */
export function trimForPrivacy<T extends { lat: number; lng: number }>(points: T[], zone: PrivacyZone | null, radiusM: number): T[] {
  if (!zone || points.length === 0) return points;
  const inside = (p: T) => haversine(p.lat, p.lng, zone.lat, zone.lng) < radiusM;
  let a = 0;
  let b = points.length - 1;
  while (a <= b && inside(points[a])) a++;
  while (b >= a && inside(points[b])) b--;
  return points.slice(a, b + 1);
}
