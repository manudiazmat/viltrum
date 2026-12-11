// VILTRUM · entrenador IA
// Recibe la conversación y un resumen de los entrenamientos que manda la app,
// comprueba el cupo diario del usuario y pregunta a Claude (API de Anthropic).
// Claude puede proponer cambios con las herramientas de _shared/actions.ts:
// la app los enseña como tarjetas y solo se aplican si la persona pulsa «Aplicar».
//
// Despliegue:
//   supabase functions deploy coach
//   supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
// Opcionales: COACH_MODEL (por defecto claude-haiku-5-5), COACH_DAILY_LIMIT (por defecto 40).

import { createClient } from 'npm:@supabase/supabase-js@2';
import { ACTIONS, ACTION_NAMES } from '../_shared/actions.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MAX_TURNS = 30;
const MAX_CHARS = 4000;
const MAX_CONTEXT = 16000;

type Block =
  | { type: 'text'; text: string }
  | { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> }
  | { type: 'tool_result'; tool_use_id: string; content: string; is_error?: boolean };
type Turn = { role: 'user' | 'assistant'; content: string | Block[] };

const SYSTEM = `Eres el entrenador de VILTRUM, una app de entrenamiento personal (fuerza, boxeo, carrera, outdoor, cardio y recuperación).
Respondes siempre en español de España, con frases cortas, claras y concretas, como un buen entrenador que conoce al usuario.
Usa los datos de entrenamiento que te da la app (están más abajo) y no inventes cifras que no aparezcan ahí; si te falta un dato, pregúntalo.
El descanso forma parte del plan: nunca empujes a entrenar con dolor o sin recuperar, ni a entrenar todos los días por mantener una racha.
No diagnosticas lesiones ni das consejo médico: ante dolor agudo, mareos, dolor en el pecho o una lesión, recomienda parar y consultar a un profesional sanitario.
No des pautas de dietas extremas ni cifras de calorías muy bajas.

Puedes proponer cambios en la app con las herramientas (plan, plantilla semanal, entrenamientos hechos, rutinas, ejercicios, objetivos, perfil y peso).
Úsalas solo cuando la persona lo pida o acepte una sugerencia tuya. Cada llamada se le muestra como una tarjeta con «Aplicar» y «Descartar»: nada cambia hasta que la pulse.
Por eso, al usarlas di «te propongo…» y nunca digas que ya está hecho. Si un cambio necesita varios pasos, propón todos en la misma respuesta.
Usa exactamente los ids que aparecen en los datos; no inventes ids. Para fechas relativas («mañana», «el jueves») calcula a partir de «Hoy».
Los resultados de propuestas anteriores te llegan como tool_result: si la persona descartó algo, no insistas.`;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

function cleanBlock(b: unknown): Block | null {
  if (!b || typeof b !== 'object') return null;
  const o = b as Record<string, unknown>;
  if (o.type === 'text' && typeof o.text === 'string') return { type: 'text', text: o.text.slice(0, MAX_CHARS) };
  if (o.type === 'tool_use' && typeof o.id === 'string' && typeof o.name === 'string' && ACTION_NAMES.has(o.name) && o.input && typeof o.input === 'object')
    return { type: 'tool_use', id: o.id.slice(0, 100), name: o.name, input: o.input as Record<string, unknown> };
  if (o.type === 'tool_result' && typeof o.tool_use_id === 'string')
    return { type: 'tool_result', tool_use_id: o.tool_use_id.slice(0, 100), content: String(o.content ?? '').slice(0, 2000), ...(o.is_error === true ? { is_error: true } : {}) };
  return null;
}

function clean(messages: unknown): Turn[] | null {
  if (!Array.isArray(messages) || messages.length === 0) return null;
  const turns: Turn[] = [];
  for (const m of messages.slice(-MAX_TURNS)) {
    if (!m || typeof m !== 'object') return null;
    const { role, content } = m as Record<string, unknown>;
    if (role !== 'user' && role !== 'assistant') return null;
    if (typeof content === 'string') {
      const text = content.trim().slice(0, MAX_CHARS);
      if (text) turns.push({ role, content: text });
    } else if (Array.isArray(content)) {
      const blocks = content.map(cleanBlock);
      if (blocks.some((b) => !b)) return null;
      const ok = (blocks as Block[]).filter((b) => (role === 'user' ? b.type !== 'tool_use' : b.type !== 'tool_result') && !(b.type === 'text' && !b.text.trim()));
      if (ok.length) turns.push({ role, content: ok });
    } else return null;
  }
  // La API exige empezar por una pregunta del usuario y terminar con un turno del usuario.
  while (turns.length && (turns[0].role !== 'user' || (Array.isArray(turns[0].content) && turns[0].content.some((b) => b.type === 'tool_result')))) turns.shift();
  if (!turns.length || turns[turns.length - 1].role !== 'user') return null;
  return turns;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);

  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) return json({ error: 'El entrenador no está configurado todavía (falta ANTHROPIC_API_KEY en Supabase).' }, 503);

  const authorization = req.headers.get('Authorization');
  if (!authorization) return json({ error: 'Sin sesión' }, 401);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Petición no válida' }, 400);
  }
  const turns = clean(body.messages);
  if (!turns) return json({ error: 'Petición no válida' }, 400);
  const context = typeof body.context === 'string' ? body.context.slice(0, MAX_CONTEXT) : '';

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, req.headers.get('apikey') ?? Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });
  const limit = Number(Deno.env.get('COACH_DAILY_LIMIT') ?? 40);
  const { data: allowed, error: quotaError } = await supabase.rpc('coach_take_quota', { daily_limit: limit });
  if (quotaError) return json({ error: quotaError.message }, 401);
  if (!allowed) return json({ error: `Has llegado al límite de ${limit} preguntas por hoy. Mañana más.` }, 429);

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model: Deno.env.get('COACH_MODEL') ?? 'claude-haiku-5-5',
      max_tokens: 1500,
      system: `${SYSTEM}\n\nDatos del usuario (generados por la app ahora):\n${context || 'Sin datos todavía.'}`,
      tools: ACTIONS,
      messages: turns,
    }),
  });

  if (!res.ok) {
    console.error('anthropic', res.status, await res.text());
    return json({ error: 'El entrenador no ha podido responder ahora. Inténtalo en un momento.' }, 502);
  }
  const out = await res.json();
  const content: Block[] = (Array.isArray(out.content) ? out.content : [])
    .filter((b: { type: string }) => b.type === 'text' || b.type === 'tool_use')
    .map((b: Record<string, unknown>) => (b.type === 'text' ? { type: 'text', text: String(b.text ?? '') } : { type: 'tool_use', id: String(b.id), name: String(b.name), input: (b.input as Record<string, unknown>) ?? {} }));
  if (!content.length) content.push({ type: 'text', text: 'No tengo una respuesta ahora mismo.' });
  const reply = content
    .filter((b): b is Extract<Block, { type: 'text' }> => b.type === 'text')
    .map((b) => b.text)
    .join('\n')
    .trim();
  return json({ content, reply });
});
