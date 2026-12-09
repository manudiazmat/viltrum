import * as Crypto from 'expo-crypto';

export function newId(): string {
  return Crypto.randomUUID();
}

export const bool = (v: unknown): boolean => v === 1 || v === true || v === '1';
export const int = (b: boolean): number => (b ? 1 : 0);

export function parseJSON<T>(text: unknown, fallback: T): T {
  if (typeof text !== 'string') return fallback;
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}
