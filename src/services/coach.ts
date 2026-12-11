import { getDb } from '../db/client';
import { notifyChange } from '../db/events';
import { newId } from '../db/ids';
import { describeAction, executeAction } from '../features/coachActions';
import { buildSnapshot, snapshotText } from '../features/snapshot';
import { askCoach, type CoachBlock } from './social/api';

/**
 * AI coach. The conversation is stored only on this device. Each question sends
 * the recent turns plus a text picture of the training (with ids) to the «coach»
 * Edge Function, which forwards it to Claude. Claude may propose changes as tool
 * calls; nothing changes until the person taps «Aplicar» on the card.
 */

export interface CoachMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string; // visible text
  blocks: CoachBlock[] | null; // Anthropic content blocks when there is more than text
  createdAt: number;
}

export type ProposalStatus = 'pending' | 'applied' | 'rejected' | 'failed' | 'invalid';

export interface CoachProposal {
  toolUseId: string;
  messageId: string;
  name: string;
  input: Record<string, unknown>;
  summary: string;
  status: ProposalStatus;
  result: string | null;
}

const HISTORY_SENT = 24;

export async function listCoachMessages(): Promise<CoachMessage[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ id: string; role: string; content: string; blocks: string | null; created_at: number }>('SELECT * FROM coach_messages ORDER BY created_at ASC, rowid ASC');
  return rows.map((r) => ({ id: r.id, role: r.role === 'assistant' ? 'assistant' : 'user', content: r.content, blocks: r.blocks ? (JSON.parse(r.blocks) as CoachBlock[]) : null, createdAt: r.created_at }));
}

export async function listProposals(): Promise<Record<string, CoachProposal>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ tool_use_id: string; message_id: string; name: string; input: string; summary: string; status: string; result: string | null }>('SELECT * FROM coach_proposals');
  const out: Record<string, CoachProposal> = {};
  for (const r of rows) out[r.tool_use_id] = { toolUseId: r.tool_use_id, messageId: r.message_id, name: r.name, input: JSON.parse(r.input), summary: r.summary, status: r.status as ProposalStatus, result: r.result };
  return out;
}

async function saveMessage(role: CoachMessage['role'], content: string, blocks: CoachBlock[] | null): Promise<CoachMessage> {
  const db = await getDb();
  const m: CoachMessage = { id: newId(), role, content, blocks, createdAt: Date.now() };
  await db.runAsync('INSERT INTO coach_messages (id, role, content, blocks, created_at) VALUES (?, ?, ?, ?, ?)', m.id, m.role, m.content, blocks ? JSON.stringify(blocks) : null, m.createdAt);
  return m;
}

async function setProposal(toolUseId: string, status: ProposalStatus, result: string | null) {
  const db = await getDb();
  await db.runAsync('UPDATE coach_proposals SET status = ?, result = ?, updated_at = ? WHERE tool_use_id = ?', status, result, Date.now(), toolUseId);
  notifyChange('coach');
}

export async function clearCoach() {
  const db = await getDb();
  await db.runAsync('DELETE FROM coach_messages');
  await db.runAsync('DELETE FROM coach_proposals');
  notifyChange('coach');
}

/** tool_result blocks for the last assistant message, if it asked for tools. Pending ones count as «not applied». */
async function pendingToolResults(): Promise<CoachBlock[]> {
  const msgs = await listCoachMessages();
  const last = msgs[msgs.length - 1];
  if (!last || last.role !== 'assistant' || !last.blocks) return [];
  const uses = last.blocks.filter((b): b is Extract<CoachBlock, { type: 'tool_use' }> => b.type === 'tool_use');
  if (!uses.length) return [];
  const props = await listProposals();
  const out: CoachBlock[] = [];
  for (const u of uses) {
    const p = props[u.id];
    if (p?.status === 'pending') await setProposal(u.id, 'rejected', 'No aplicado: la persona siguió hablando sin aplicarlo.');
    const status = p?.status === 'pending' ? 'rejected' : p?.status;
    const content =
      status === 'applied' ? (p!.result ?? 'Aplicado.') : status === 'rejected' ? 'La persona ha decidido no aplicar este cambio.' : `No se pudo aplicar: ${p?.result ?? 'error desconocido'}`;
    out.push({ type: 'tool_result', tool_use_id: u.id, content, ...(status === 'failed' || status === 'invalid' ? { is_error: true } : {}) });
  }
  return out;
}

/** Sends a question. Returns when the coach's answer (and its proposals) is saved. */
export async function askCoachAndSave(question: string): Promise<void> {
  const text = question.trim();
  const results = await pendingToolResults();
  await saveMessage('user', text, results.length ? [...results, { type: 'text', text }] : null);
  notifyChange('coach');
  await requestAnswer();
}

/** Retries when the last saved turn is the person's and has no answer. */
export async function retryLast(): Promise<void> {
  const all = await listCoachMessages();
  if (!all.length || all[all.length - 1].role !== 'user') return;
  await requestAnswer();
}

async function requestAnswer() {
  const history = trimHistory(await listCoachMessages()).map((m) => ({ role: m.role, content: m.blocks ?? m.content }));
  const context = snapshotText(await buildSnapshot());
  const blocks = await askCoach(history, context);
  const text = blocks
    .filter((b): b is Extract<CoachBlock, { type: 'text' }> => b.type === 'text')
    .map((b) => b.text)
    .join('\n')
    .trim();
  const uses = blocks.filter((b): b is Extract<CoachBlock, { type: 'tool_use' }> => b.type === 'tool_use');
  const msg = await saveMessage('assistant', text, uses.length ? blocks : null);
  const db = await getDb();
  for (const u of uses) {
    let summary: string;
    let status: ProposalStatus = 'pending';
    let result: string | null = null;
    try {
      summary = await describeAction(u.name, u.input);
    } catch (e) {
      summary = `Cambio no válido (${u.name})`;
      status = 'invalid';
      result = e instanceof Error ? e.message : String(e);
    }
    await db.runAsync(
      'INSERT OR REPLACE INTO coach_proposals (tool_use_id, message_id, name, input, summary, status, result, updated_at) VALUES (?,?,?,?,?,?,?,?)',
      u.id, msg.id, u.name, JSON.stringify(u.input ?? {}), summary, status, result, Date.now(),
    );
  }
  notifyChange('coach');
}

/** The API needs the history to start with a plain question and never split a tool call from its result. */
function trimHistory(all: CoachMessage[]): CoachMessage[] {
  let h = all.slice(-HISTORY_SENT);
  while (h.length && (h[0].role !== 'user' || (h[0].blocks ?? []).some((b) => b.type === 'tool_result'))) h = h.slice(1);
  return h;
}

export async function applyProposal(toolUseId: string): Promise<void> {
  const props = await listProposals();
  const p = props[toolUseId];
  if (!p || p.status !== 'pending') return;
  try {
    const result = await executeAction(p.name, p.input);
    await setProposal(toolUseId, 'applied', result);
  } catch (e) {
    await setProposal(toolUseId, 'failed', e instanceof Error ? e.message : String(e));
  }
}

export async function rejectProposal(toolUseId: string): Promise<void> {
  const props = await listProposals();
  if (props[toolUseId]?.status !== 'pending') return;
  await setProposal(toolUseId, 'rejected', null);
}
