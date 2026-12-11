import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { notifyChange } from '../db/events';
import { getSettings, setSetting } from '../db/repos/core';
import { supa, socialError } from '../services/social/client';
import { SUPABASE_URL } from '../services/social/config';
import { currentUserId, ensureSession } from '../services/social/api';
import { executeAction } from './coachActions';
import { buildSnapshot } from './snapshot';

/**
 * «Conectar con la app de Claude». When on:
 *  - the device uploads a training summary (src/features/snapshot.ts) to the person's Supabase,
 *  - the «mcp» Edge Function serves it to Claude as a custom connector,
 *  - changes Claude asks for land in coach_commands and are applied here, on the device.
 * When off, the summary and the personal link are deleted from the server.
 */

export interface ClaudeCommand {
  id: string;
  action: string;
  args: Record<string, unknown>;
  status: 'pending' | 'applied' | 'failed';
  result: string | null;
  createdAt: string;
  appliedAt: string | null;
}

const LINK_KEY = 'viltrum.claude.link';

async function readLink(): Promise<string | null> {
  try {
    return Platform.OS === 'web' ? (globalThis.localStorage?.getItem(LINK_KEY) ?? null) : await SecureStore.getItemAsync(LINK_KEY);
  } catch {
    return null;
  }
}
async function writeLink(v: string | null) {
  if (Platform.OS === 'web') {
    if (v) globalThis.localStorage?.setItem(LINK_KEY, v);
    else globalThis.localStorage?.removeItem(LINK_KEY);
  } else if (v) await SecureStore.setItemAsync(LINK_KEY, v, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  else await SecureStore.deleteItemAsync(LINK_KEY);
}

export const connectorUrl = (token: string) => `${SUPABASE_URL}/functions/v1/mcp/${token}`;

/** The connector URL to paste in Claude, if this device created one. */
export async function getConnectorUrl(): Promise<string | null> {
  const t = await readLink();
  return t ? connectorUrl(t) : null;
}

export async function isConnectorOn(): Promise<boolean> {
  return (await getSettings()).claudeConnector;
}

export async function enableConnector(): Promise<string> {
  await ensureSession();
  await uploadSnapshot(true);
  const { data, error } = await supa().rpc('create_mcp_token');
  if (error) throw socialError(error);
  await writeLink(String(data));
  await setSetting('claudeConnector', true);
  notifyChange('claude');
  return connectorUrl(String(data));
}

/** New link; the old one stops working at once. */
export async function regenerateLink(): Promise<string> {
  const { data, error } = await supa().rpc('create_mcp_token');
  if (error) throw socialError(error);
  await writeLink(String(data));
  notifyChange('claude');
  return connectorUrl(String(data));
}

export async function disableConnector() {
  const uid = await currentUserId();
  if (uid) {
    const sb = supa();
    await sb.from('mcp_tokens').delete().eq('user_id', uid);
    await sb.from('training_snapshots').delete().eq('user_id', uid);
  }
  await writeLink(null);
  await setSetting('claudeConnector', false);
  notifyChange('claude');
}

let lastUpload = 0;
export function lastUploadAt() {
  return lastUpload;
}

/** Sends the current summary. Skipped when the connector is off (unless forced while turning it on). */
export async function uploadSnapshot(force = false) {
  if (!force && !(await isConnectorOn())) return;
  const uid = await ensureSession();
  const data = await buildSnapshot();
  const { error } = await supa().from('training_snapshots').upsert({ user_id: uid, data, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  if (error) throw socialError(error);
  lastUpload = Date.now();
  notifyChange('claude');
}

let applying: Promise<number> | null = null;

/** Applies the changes Claude asked for, oldest first. Returns how many were processed. */
export function applyPendingCommands(): Promise<number> {
  if (applying) return applying;
  applying = (async () => {
    if (!(await isConnectorOn())) return 0;
    const uid = await ensureSession();
    const sb = supa();
    const { data, error } = await sb.from('coach_commands').select('*').eq('user_id', uid).eq('status', 'pending').order('created_at', { ascending: true }).limit(50);
    if (error) throw socialError(error);
    const rows = (data ?? []) as { id: string; action: string; args: Record<string, unknown> }[];
    for (const r of rows) {
      let status: 'applied' | 'failed' = 'applied';
      let result: string;
      try {
        result = await executeAction(r.action, r.args ?? {});
      } catch (e) {
        status = 'failed';
        result = e instanceof Error ? e.message : String(e);
      }
      await sb.from('coach_commands').update({ status, result: result.slice(0, 2000), applied_at: new Date().toISOString() }).eq('id', r.id);
    }
    if (rows.length) {
      await uploadSnapshot().catch(() => null);
      notifyChange('claude');
    }
    return rows.length;
  })().finally(() => {
    applying = null;
  });
  return applying;
}

export async function recentCommands(limit = 15): Promise<ClaudeCommand[]> {
  const uid = await currentUserId();
  if (!uid) return [];
  const { data, error } = await supa().from('coach_commands').select('*').eq('user_id', uid).order('created_at', { ascending: false }).limit(limit);
  if (error) throw socialError(error);
  return ((data ?? []) as Record<string, unknown>[]).map((r) => ({
    id: String(r.id),
    action: String(r.action),
    args: (r.args as Record<string, unknown>) ?? {},
    status: r.status as ClaudeCommand['status'],
    result: (r.result as string | null) ?? null,
    createdAt: String(r.created_at),
    appliedAt: (r.applied_at as string | null) ?? null,
  }));
}

/** Live: apply a change as soon as Claude asks for it, while the app is open. */
export function watchCommands(): () => void {
  const sb = supa();
  const ch = sb
    .channel(`claude-commands:${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'coach_commands' }, () => {
      void applyPendingCommands().catch(() => null);
    })
    .subscribe();
  return () => {
    void sb.removeChannel(ch);
  };
}
