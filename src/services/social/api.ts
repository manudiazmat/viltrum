import type { RealtimeChannel } from '@supabase/supabase-js';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import type { DayKind, DayMap } from '../../domain/streak';
import type { ISODate } from '../../domain/types';
import { supa, socialError } from './client';
import { SUPABASE_URL } from './config';

// ── Types (mirror supabase/schema.sql) ──────────────────────────────────────

export interface SocialProfile {
  id: string;
  displayName: string;
  avatarPath: string | null;
  friendCode: string;
  updatedAt: string;
}

export interface Friend {
  id: string;
  displayName: string;
  avatarPath: string | null;
  friendSince: string; // ISO timestamp
  conversationId: string | null;
}

export interface ConversationSummary {
  id: string;
  kind: 'direct' | 'group';
  title: string;
  lastMessageAt: string;
  lastBody: string | null;
  lastSender: string | null;
  unread: number;
  otherId: string | null;
  avatarPath: string | null;
  memberCount: number;
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  createdAt: string;
}

export interface Member {
  id: string;
  displayName: string;
  avatarPath: string | null;
}

async function run<T>(p: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  let res: { data: T; error: unknown };
  try {
    res = await p;
  } catch (e) {
    throw socialError(e);
  }
  if (res.error) throw socialError(res.error);
  return res.data;
}

// ── Session: one anonymous account per device ──────────────────────────────

export async function ensureSession(): Promise<string> {
  const sb = supa();
  try {
    const { data } = await sb.auth.getSession();
    if (data.session?.user) return data.session.user.id;
    const { data: signed, error } = await sb.auth.signInAnonymously();
    if (error) throw error;
    if (!signed.user) throw new Error('No se pudo crear la sesión.');
    return signed.user.id;
  } catch (e) {
    throw socialError(e);
  }
}

export async function currentUserId(): Promise<string | null> {
  const { data } = await supa().auth.getSession();
  return data.session?.user.id ?? null;
}

// ── Profile ────────────────────────────────────────────────────────────────

const mapProfile = (r: Record<string, unknown>): SocialProfile => ({
  id: String(r.id),
  displayName: String(r.display_name ?? ''),
  avatarPath: (r.avatar_path as string | null) ?? null,
  friendCode: String(r.friend_code ?? ''),
  updatedAt: String(r.updated_at ?? ''),
});

export async function getMyProfile(): Promise<SocialProfile | null> {
  const uid = await ensureSession();
  const rows = await run(supa().from('profiles').select('*').eq('id', uid).limit(1));
  const r = (rows as Record<string, unknown>[])[0];
  return r ? mapProfile(r) : null;
}

export async function createProfile(displayName: string): Promise<SocialProfile> {
  const uid = await ensureSession();
  const row = await run(supa().from('profiles').insert({ id: uid, display_name: displayName.trim() }).select('*').single());
  return mapProfile(row as Record<string, unknown>);
}

export async function updateProfile(patch: { displayName?: string; avatarPath?: string | null }): Promise<SocialProfile> {
  const uid = await ensureSession();
  const body: Record<string, unknown> = {};
  if (patch.displayName !== undefined) body.display_name = patch.displayName.trim();
  if (patch.avatarPath !== undefined) body.avatar_path = patch.avatarPath;
  const row = await run(supa().from('profiles').update(body).eq('id', uid).select('*').single());
  return mapProfile(row as Record<string, unknown>);
}

/** Public URL of a profile photo. `v` busts caches after a change. */
export function avatarUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return `${SUPABASE_URL}/storage/v1/object/public/avatars/${path}`;
}

/**
 * Picks a photo (camera or library), crops it square, shrinks it to 512 px and uploads it.
 * Returns the new storage path, or null if the person cancelled.
 */
export async function pickAndUploadAvatar(source: 'camera' | 'library', previousPath: string | null): Promise<string | null> {
  const perm = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new Error(source === 'camera' ? 'Sin permiso de cámara. Puedes activarlo en Ajustes › VILTRUM.' : 'Sin permiso de fotos. Puedes activarlo en Ajustes › VILTRUM.');
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1, exif: false };
  const res = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (res.canceled || !res.assets?.length) return null;
  const asset = res.assets[0];

  // Centred square (the iPhone picker already crops; the browser one doesn't), then 512 px.
  const ctx = ImageManipulator.manipulate(asset.uri);
  if (asset.width && asset.height && asset.width !== asset.height) {
    const side = Math.min(asset.width, asset.height);
    ctx.crop({ originX: Math.floor((asset.width - side) / 2), originY: Math.floor((asset.height - side) / 2), width: side, height: side });
  }
  const ref = await ctx.resize({ width: 512, height: 512 }).renderAsync();
  const out = await ref.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  const bytes = await (await fetch(out.uri)).arrayBuffer();

  const uid = await ensureSession();
  const path = `${uid}/${Date.now()}.jpg`;
  await run(supa().storage.from('avatars').upload(path, bytes, { contentType: 'image/jpeg', upsert: false }));
  await updateProfile({ avatarPath: path });
  if (previousPath && previousPath !== path) await supa().storage.from('avatars').remove([previousPath]).catch(() => null);
  return path;
}

export async function removeAvatar(path: string | null) {
  await updateProfile({ avatarPath: null });
  if (path) await supa().storage.from('avatars').remove([path]).catch(() => null);
}

/** Deletes the profile, friends, chats and photo from the server. Training data on the device is untouched. */
export async function deleteAccount(avatarPath: string | null) {
  await ensureSession();
  const uid = await currentUserId();
  if (uid) {
    const list = await supa().storage.from('avatars').list(uid).catch(() => null);
    const files = (list?.data ?? []).map((f) => `${uid}/${f.name}`);
    if (avatarPath && !files.includes(avatarPath)) files.push(avatarPath);
    if (files.length) await supa().storage.from('avatars').remove(files).catch(() => null);
  }
  await run(supa().rpc('delete_my_account'));
  await supa().auth.signOut({ scope: 'local' }).catch(() => null);
}

// ── Friends ────────────────────────────────────────────────────────────────

export function formatFriendCode(code: string): string {
  const c = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return c.length === 8 ? `${c.slice(0, 4)}-${c.slice(4)}` : c;
}

export async function addFriend(code: string): Promise<string> {
  await ensureSession();
  return String(await run(supa().rpc('add_friend', { code })));
}

export async function removeFriend(friendId: string) {
  await ensureSession();
  await run(supa().rpc('remove_friend', { friend: friendId }));
}

export async function listFriends(): Promise<Friend[]> {
  await ensureSession();
  const rows = (await run(supa().rpc('my_friends'))) as Record<string, unknown>[];
  return (rows ?? []).map((r) => ({
    id: String(r.id),
    displayName: String(r.display_name ?? ''),
    avatarPath: (r.avatar_path as string | null) ?? null,
    friendSince: String(r.friend_since),
    conversationId: (r.conversation_id as string | null) ?? null,
  }));
}

// ── Activity days (for streaks) ────────────────────────────────────────────

/** Mirrors the device's day map for [from, to] on the server: upserts what is there, deletes what isn't. */
export async function publishActivity(map: DayMap, from: ISODate, to: ISODate) {
  const uid = await ensureSession();
  const sb = supa();
  const remote = (await run(sb.from('activity_days').select('day, kind').eq('user_id', uid).gte('day', from).lte('day', to))) as { day: string; kind: DayKind }[];
  const remoteMap = new Map(remote.map((r) => [r.day, r.kind]));
  const upserts = Object.entries(map)
    .filter(([day, kind]) => day >= from && day <= to && remoteMap.get(day) !== kind)
    .map(([day, kind]) => ({ user_id: uid, day, kind, updated_at: new Date().toISOString() }));
  const deletes = remote.filter((r) => !map[r.day]).map((r) => r.day);
  if (upserts.length) await run(sb.from('activity_days').upsert(upserts, { onConflict: 'user_id,day' }));
  if (deletes.length) await run(sb.from('activity_days').delete().eq('user_id', uid).in('day', deletes));
}

/** Day maps for the given people (you and your friends; RLS hides everyone else). */
export async function fetchActivity(userIds: string[], since: ISODate): Promise<Record<string, DayMap>> {
  if (!userIds.length) return {};
  const rows = (await run(supa().from('activity_days').select('user_id, day, kind').in('user_id', userIds).gte('day', since).limit(20000))) as { user_id: string; day: string; kind: DayKind }[];
  const out: Record<string, DayMap> = {};
  for (const id of userIds) out[id] = {};
  for (const r of rows) (out[r.user_id] ??= {})[r.day] = r.kind;
  return out;
}

// ── Conversations ──────────────────────────────────────────────────────────

export async function listConversations(): Promise<ConversationSummary[]> {
  await ensureSession();
  const rows = (await run(supa().rpc('my_conversations'))) as Record<string, unknown>[];
  return (rows ?? []).map((r) => ({
    id: String(r.id),
    kind: r.kind === 'group' ? 'group' : 'direct',
    title: String((r.kind === 'group' ? r.title : r.other_name) ?? 'Chat'),
    lastMessageAt: String(r.last_message_at),
    lastBody: (r.last_body as string | null) ?? null,
    lastSender: (r.last_sender as string | null) ?? null,
    unread: Number(r.unread ?? 0),
    otherId: (r.other_id as string | null) ?? null,
    avatarPath: (r.other_avatar as string | null) ?? null,
    memberCount: Number(r.member_count ?? 0),
  }));
}

export async function createGroup(title: string, memberIds: string[]): Promise<string> {
  await ensureSession();
  return String(await run(supa().rpc('create_group', { title, member_ids: memberIds })));
}

export async function leaveGroup(conversationId: string) {
  await ensureSession();
  await run(supa().rpc('leave_group', { conv: conversationId }));
}

export async function markRead(conversationId: string) {
  await run(supa().rpc('mark_read', { conv: conversationId }));
}

export async function conversationMembers(conversationId: string): Promise<Member[]> {
  const rows = (await run(supa().from('conversation_members').select('user_id, profiles(id, display_name, avatar_path)').eq('conversation_id', conversationId))) as unknown as {
    user_id: string;
    profiles: { id: string; display_name: string; avatar_path: string | null } | null;
  }[];
  return rows.map((r) => ({ id: r.user_id, displayName: r.profiles?.display_name ?? 'Alguien', avatarPath: r.profiles?.avatar_path ?? null }));
}

export async function conversationInfo(conversationId: string): Promise<{ kind: 'direct' | 'group'; title: string | null } | null> {
  const rows = (await run(supa().from('conversations').select('kind, title').eq('id', conversationId).limit(1))) as { kind: string; title: string | null }[];
  const r = rows[0];
  return r ? { kind: r.kind === 'group' ? 'group' : 'direct', title: r.title } : null;
}

const mapMessage = (r: Record<string, unknown>): Message => ({
  id: String(r.id),
  conversationId: String(r.conversation_id),
  senderId: String(r.sender_id),
  body: String(r.body ?? ''),
  createdAt: String(r.created_at),
});

/** Newest first. Pass `before` (an ISO timestamp) to page back. */
export async function listMessages(conversationId: string, before?: string, limit = 50): Promise<Message[]> {
  let q = supa().from('messages').select('*').eq('conversation_id', conversationId).order('created_at', { ascending: false }).limit(limit);
  if (before) q = q.lt('created_at', before);
  return ((await run(q)) as Record<string, unknown>[]).map(mapMessage);
}

export async function sendMessage(conversationId: string, body: string): Promise<Message> {
  const uid = await ensureSession();
  const row = await run(supa().from('messages').insert({ conversation_id: conversationId, sender_id: uid, body: body.trim() }).select('*').single());
  return mapMessage(row as Record<string, unknown>);
}

/** Live new messages. `conversationId` null = every chat you are in (RLS filters the rest). Returns an unsubscribe. */
export function onNewMessages(conversationId: string | null, cb: (m: Message) => void): () => void {
  const sb = supa();
  const name = `messages:${conversationId ?? 'all'}:${Math.random().toString(36).slice(2)}`;
  const ch: RealtimeChannel = sb
    .channel(name)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'messages', ...(conversationId ? { filter: `conversation_id=eq.${conversationId}` } : {}) },
      (payload) => cb(mapMessage(payload.new as Record<string, unknown>)),
    )
    .subscribe();
  return () => {
    void sb.removeChannel(ch);
  };
}

// ── AI coach (Supabase Edge Function «coach») ───────────────────────────────

/** Anthropic content blocks the coach exchanges (text, tool calls and their results). */
export type CoachBlock =
  | { type: 'text'; text: string }
  | { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> }
  | { type: 'tool_result'; tool_use_id: string; content: string; is_error?: boolean };

export async function askCoach(messages: { role: 'user' | 'assistant'; content: string | CoachBlock[] }[], context: string): Promise<CoachBlock[]> {
  await ensureSession();
  const { data, error } = await supa().functions.invoke('coach', { body: { messages, context } });
  if (error) {
    // The function answers errors as JSON { error }; surface that text when present.
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === 'function') {
      const body = await ctx.json().catch(() => null);
      if (body?.error) throw new Error(String(body.error));
    }
    if (/not found|404/i.test(error.message)) throw new Error('El entrenador aún no está instalado en el servidor (falta desplegar la función «coach»).');
    throw socialError(error);
  }
  const d = data as { content?: CoachBlock[]; reply?: string };
  if (Array.isArray(d?.content)) return d.content.filter((b) => b && (b.type === 'text' || b.type === 'tool_use'));
  return [{ type: 'text', text: String(d?.reply ?? '') }];
}

export const isWeb = Platform.OS === 'web';
