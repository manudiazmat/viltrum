// VILTRUM · lógica del conector MCP (sin dependencias de Deno ni de Supabase, para poder probarla).
// La app de Claude llama aquí con JSON-RPC (MCP «Streamable HTTP», respuestas JSON).
// Leer: se responde con el resumen que subió la app. Cambiar: se deja en cola y la app lo aplica.

import { ACTIONS, ACTION_NAMES, type ActionDef } from '../_shared/actions.ts';

export interface CommandRow {
  id: string;
  action: string;
  args: Record<string, unknown>;
  status: 'pending' | 'applied' | 'failed';
  result: string | null;
  created_at: string;
  applied_at: string | null;
}

export interface Store {
  snapshot(): Promise<{ data: Snapshot; updatedAt: string } | null>;
  queue(action: string, args: Record<string, unknown>): Promise<string>;
  command(id: string): Promise<CommandRow | null>;
  recent(limit: number): Promise<CommandRow[]>;
}

// Shape written by the app (src/features/snapshot.ts). Only what the tools read is typed here.
type Row = Record<string, unknown>;
export interface Snapshot {
  today: string;
  profile: Row;
  streak: Row;
  sports: Row[];
  sessions: (Row & { id: string; date: string; sportId: string })[];
  plan: (Row & { id: string; date: string })[];
  template: Row[];
  routines: (Row & { id: string; name: string })[];
  exercises: (Row & { id: string; name: string; group: string })[];
  goals: Row[];
  bodyWeight: Row[];
  records: Row[];
}

export const SUPPORTED_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];

const INSTRUCTIONS = `VILTRUM es la app de entrenamiento de esta persona (fuerza, boxeo, carrera, outdoor, cardio, recuperación).
Para responder sobre sus entrenamientos, plan, rutinas u objetivos, empieza por get_overview y usa los ids que devuelven las herramientas.
Los cambios (plan_*, session_*, routine_*, goal_*, profile_update, body_weight_log…) se aplican en su iPhone: si la app está abierta, en segundos; si no, cuando la abra. Di claramente cuál de los dos casos ha ocurrido según la respuesta.
El descanso forma parte del plan y no rompe la racha. No des consejo médico.`;

interface Tool {
  name: string;
  title?: string;
  description: string;
  inputSchema: ActionDef['input_schema'];
  annotations?: Record<string, unknown>;
}

const obj = (properties: Record<string, unknown> = {}, required: string[] = []) => ({ type: 'object' as const, properties, required, additionalProperties: false });
const dateP = { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' };

const READ_TOOLS: Tool[] = [
  { name: 'get_overview', title: 'Resumen', description: 'Resumen de VILTRUM: perfil, racha, plan de esta semana y la siguiente, objetivos, últimos entrenamientos y cambios pendientes. Empieza por aquí.', inputSchema: obj() },
  { name: 'list_sessions', title: 'Entrenamientos hechos', description: 'Entrenamientos completados (hasta un año atrás), del más reciente al más antiguo. Filtra por fechas o disciplina. Las sesiones de fuerza de las últimas 8 semanas incluyen series por ejercicio.', inputSchema: obj({ from: dateP, to: dateP, sport_id: { type: 'string' }, limit: { type: 'integer', minimum: 1, maximum: 200 } }) },
  { name: 'get_plan', title: 'Plan', description: 'Actividades planificadas entre dos fechas (por defecto de hace 7 días a 4 semanas vista), con su id, si son descanso y si ya están hechas.', inputSchema: obj({ from: dateP, to: dateP }) },
  { name: 'get_template', title: 'Plantilla semanal', description: 'La plantilla semanal (lo que se repite cada semana). weekday 1 = lunes … 7 = domingo.', inputSchema: obj() },
  { name: 'list_routines', title: 'Rutinas', description: 'Rutinas de fuerza con sus ejercicios, series, repeticiones y descansos.', inputSchema: obj() },
  { name: 'list_exercises', title: 'Ejercicios', description: 'Biblioteca de ejercicios (nombre, id y grupo muscular). Filtra por texto o grupo.', inputSchema: obj({ query: { type: 'string' }, group: { type: 'string' } }) },
  { name: 'get_goals', title: 'Objetivos', description: 'Objetivos semanales y mensuales con su progreso actual.', inputSchema: obj() },
  { name: 'get_body', title: 'Peso y récords', description: 'Últimos registros de peso corporal y récords personales.', inputSchema: obj() },
  { name: 'get_pending_changes', title: 'Cambios pedidos', description: 'Los últimos cambios pedidos desde Claude y si ya se aplicaron en el iPhone.', inputSchema: obj({ limit: { type: 'integer', minimum: 1, maximum: 50 } }) },
];

const DESTRUCTIVE = new Set(['plan_delete', 'template_delete_day', 'session_delete', 'routine_delete', 'goal_delete']);

export const TOOLS: Tool[] = [
  ...READ_TOOLS.map((t) => ({ ...t, annotations: { readOnlyHint: true, openWorldHint: false } })),
  ...ACTIONS.map((a) => ({
    name: a.name,
    description: `${a.description} (Se aplica en la app VILTRUM del iPhone.)`,
    inputSchema: a.input_schema,
    annotations: { readOnlyHint: false, destructiveHint: DESTRUCTIVE.has(a.name), idempotentHint: false, openWorldHint: false },
  })),
];

type Json = Record<string, unknown>;
type RpcMsg = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Json };

const text = (t: string, isError = false) => ({ content: [{ type: 'text', text: t }], ...(isError ? { isError: true } : {}) });
const dump = (v: unknown) => text(JSON.stringify(v, null, 1));

function addDays(iso: string, n: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

export interface Options {
  /** How long a change call waits for the app to apply it before answering «queued». */
  waitMs?: number;
  pollMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

async function readTool(name: string, args: Json, store: Store) {
  const snap = await store.snapshot();
  if (name === 'get_pending_changes') {
    const rows = await store.recent(Math.min(Number(args.limit ?? 10), 50));
    return dump(rows.map((r) => ({ id: r.id, action: r.action, status: r.status, result: r.result, requestedAt: r.created_at, appliedAt: r.applied_at })));
  }
  if (!snap) return text('VILTRUM todavía no ha enviado tus datos. Abre la app en el iPhone con el conector activado (Social › Conectar con la app de Claude) y vuelve a preguntar.', true);
  const s = snap.data;
  const age = `Datos enviados por la app: ${snap.updatedAt}.`;
  switch (name) {
    case 'get_overview': {
      const weekStart = s.today;
      const pending = (await store.recent(20)).filter((r) => r.status === 'pending').length;
      return dump({
        note: age,
        today: s.today,
        profile: s.profile,
        streak: s.streak,
        plan_next_14_days: s.plan.filter((a) => a.date >= weekStart && a.date <= addDays(weekStart, 13)),
        goals: s.goals,
        last_sessions: s.sessions.slice(0, 8),
        routines: s.routines.map((r) => ({ id: r.id, name: r.name })),
        pending_changes: pending,
      });
    }
    case 'list_sessions': {
      let list = s.sessions;
      if (typeof args.from === 'string') list = list.filter((x) => x.date >= (args.from as string));
      if (typeof args.to === 'string') list = list.filter((x) => x.date <= (args.to as string));
      if (typeof args.sport_id === 'string') list = list.filter((x) => x.sportId === args.sport_id);
      const limit = Math.min(Number(args.limit ?? 50), 200);
      return dump({ note: age, total: list.length, sessions: list.slice(0, limit) });
    }
    case 'get_plan': {
      const from = typeof args.from === 'string' ? args.from : addDays(s.today, -7);
      const to = typeof args.to === 'string' ? args.to : addDays(s.today, 28);
      return dump({ note: `${age} El plan enviado cubre de 4 semanas atrás a 8 semanas vista.`, from, to, plan: s.plan.filter((a) => a.date >= from && a.date <= to) });
    }
    case 'get_template':
      return dump({ note: age, template: s.template });
    case 'list_routines':
      return dump({ note: age, routines: s.routines });
    case 'list_exercises': {
      let list = s.exercises;
      if (typeof args.query === 'string' && args.query.trim()) list = list.filter((e) => fold(e.name).includes(fold(args.query as string)));
      if (typeof args.group === 'string') list = list.filter((e) => e.group === args.group);
      return dump({ exercises: list });
    }
    case 'get_goals':
      return dump({ note: age, goals: s.goals });
    case 'get_body':
      return dump({ note: age, bodyWeight: s.bodyWeight, records: s.records });
  }
  return text(`Herramienta desconocida: ${name}`, true);
}

function missingRequired(name: string, args: Json): string[] {
  const def = ACTIONS.find((a) => a.name === name);
  return (def?.input_schema.required ?? []).filter((k) => args[k] === undefined || args[k] === null || args[k] === '');
}

async function writeTool(name: string, args: Json, store: Store, opts: Options) {
  const missing = missingRequired(name, args);
  if (missing.length) return text(`Faltan datos: ${missing.join(', ')}.`, true);
  const id = await store.queue(name, args);
  const sleep = opts.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const deadline = Date.now() + (opts.waitMs ?? 8000);
  while (Date.now() < deadline) {
    await sleep(opts.pollMs ?? 700);
    const row = await store.command(id);
    if (row && row.status === 'applied') return text(`Aplicado en VILTRUM. ${row.result ?? ''}`.trim());
    if (row && row.status === 'failed') return text(`VILTRUM no pudo aplicarlo: ${row.result ?? 'error desconocido'}`, true);
  }
  return text(`Pedido registrado (id ${id}). La app VILTRUM no lo ha aplicado todavía (seguramente está cerrada): se aplicará en cuanto se abra en el iPhone. Puedes comprobarlo con get_pending_changes.`);
}

/** Handles one JSON-RPC message. Returns the response object, or null for notifications. */
export async function handleMessage(msg: RpcMsg, store: Store, opts: Options = {}): Promise<Json | null> {
  const isNotification = msg.id === undefined || msg.id === null;
  const reply = (result: unknown) => ({ jsonrpc: '2.0', id: msg.id, result });
  const fail = (code: number, message: string) => ({ jsonrpc: '2.0', id: msg.id ?? null, error: { code, message } });
  if (msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return isNotification ? null : fail(-32600, 'Invalid Request');

  switch (msg.method) {
    case 'initialize': {
      const asked = String(msg.params?.protocolVersion ?? '');
      return reply({
        protocolVersion: SUPPORTED_VERSIONS.includes(asked) ? asked : SUPPORTED_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'viltrum', title: 'VILTRUM', version: '0.7.0' },
        instructions: INSTRUCTIONS,
      });
    }
    case 'ping':
      return reply({});
    case 'tools/list':
      return reply({ tools: TOOLS });
    case 'tools/call': {
      const name = String(msg.params?.name ?? '');
      const args = (msg.params?.arguments && typeof msg.params.arguments === 'object' ? msg.params.arguments : {}) as Json;
      try {
        if (READ_TOOLS.some((t) => t.name === name)) return reply(await readTool(name, args, store));
        if (ACTION_NAMES.has(name)) return reply(await writeTool(name, args, store, opts));
        return fail(-32602, `Herramienta desconocida: ${name}`);
      } catch (e) {
        return reply(text(`Error en el servidor de VILTRUM: ${e instanceof Error ? e.message : String(e)}`, true));
      }
    }
    default:
      if (isNotification) return null; // notifications/initialized, notifications/cancelled…
      return fail(-32601, `Método no soportado: ${msg.method}`);
  }
}

/** Full HTTP handling for POST bodies (single message or batch). */
export async function handleBody(body: unknown, store: Store, opts: Options = {}): Promise<{ status: number; json?: unknown }> {
  if (Array.isArray(body)) {
    const out = (await Promise.all(body.map((m) => handleMessage(m as RpcMsg, store, opts)))).filter(Boolean);
    return out.length ? { status: 200, json: out } : { status: 202 };
  }
  if (!body || typeof body !== 'object') return { status: 400, json: { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } } };
  const res = await handleMessage(body as RpcMsg, store, opts);
  return res ? { status: 200, json: res } : { status: 202 };
}
