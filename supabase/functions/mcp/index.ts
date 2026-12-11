// VILTRUM · conector para la app de Claude (servidor MCP remoto).
//
// URL del conector: https://<proyecto>.supabase.co/functions/v1/mcp/<enlace-personal>
// El enlace personal lo genera la app en Social › Conectar con la app de Claude.
// Solo se guarda su hash (tabla mcp_tokens). Quien tenga el enlace puede usar el conector:
// trátalo como una contraseña y genera uno nuevo si se filtra.
//
// Despliegue (sin verificación de JWT: Claude no envía sesión de Supabase, se autentica con el enlace):
//   supabase functions deploy mcp --no-verify-jwt
// (o, desde la web, desactiva «Enforce JWT verification» en los ajustes de la función)

import { createClient } from 'npm:@supabase/supabase-js@2';
import { handleBody, type CommandRow, type Store } from './handler.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, mcp-protocol-version, mcp-session-id',
  'Access-Control-Allow-Methods': 'POST, GET, DELETE, OPTIONS',
};

function serviceKey(): string {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  const raw = Deno.env.get('SUPABASE_SECRET_KEYS') ?? '';
  try {
    const parsed = JSON.parse(raw);
    const first = Object.values(parsed).find((v) => typeof v === 'string');
    if (first) return first as string;
  } catch {
    // not JSON: use as is
  }
  return raw;
}

const admin = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey(), { auth: { persistSession: false } });

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function json(body: unknown, status = 200) {
  return new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

function storeFor(userId: string): Store {
  return {
    async snapshot() {
      const { data } = await admin.from('training_snapshots').select('data, updated_at').eq('user_id', userId).maybeSingle();
      return data ? { data: data.data, updatedAt: data.updated_at } : null;
    },
    async queue(action, args) {
      const { data, error } = await admin.from('coach_commands').insert({ user_id: userId, action, args }).select('id').single();
      if (error) throw new Error(error.message);
      return data.id as string;
    },
    async command(id) {
      const { data } = await admin.from('coach_commands').select('*').eq('id', id).eq('user_id', userId).maybeSingle();
      return (data as CommandRow | null) ?? null;
    },
    async recent(limit) {
      const { data } = await admin.from('coach_commands').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(limit);
      return (data as CommandRow[] | null) ?? [];
    },
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  // The personal link: last path segment, or «Authorization: Bearer <enlace>».
  const segs = new URL(req.url).pathname.split('/').filter(Boolean);
  const fromPath = segs.length && segs[segs.length - 1] !== 'mcp' ? segs[segs.length - 1] : '';
  const bearer = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const token = /^[0-9a-f]{64}$/.test(fromPath) ? fromPath : /^[0-9a-f]{64}$/.test(bearer) ? bearer : '';
  if (!token) return json({ error: 'Falta el enlace personal del conector. Cópialo desde VILTRUM › Social › Conectar con la app de Claude.' }, 404);

  const { data: row } = await admin.from('mcp_tokens').select('id, user_id').eq('token_hash', await sha256(token)).maybeSingle();
  if (!row) return json({ error: 'Este enlace ya no es válido. Genera uno nuevo en VILTRUM y vuelve a añadir el conector.' }, 404);

  if (req.method === 'GET') return json({ error: 'Este servidor no abre streams SSE; usa POST.' }, 405);
  if (req.method === 'DELETE') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);

  void admin.from('mcp_tokens').update({ last_used_at: new Date().toISOString() }).eq('id', row.id);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400);
  }
  const res = await handleBody(body, storeFor(row.user_id));
  return res.status === 202 ? new Response(null, { status: 202, headers: CORS }) : json(res.json, res.status);
});
