import { ACTION_NAMES, GOAL_METRICS, MUSCLE_GROUPS } from '../../supabase/functions/_shared/actions';
import { deleteGoal, listGoals, saveGoal, saveMeasurement } from '../db/repos/body';
import { getProfile, saveProfile } from '../db/repos/core';
import { archiveRoutine, getRoutine, listExercises, saveExercise, saveRoutine } from '../db/repos/library';
import { applyTemplateToWeek, deletePlanned, deleteTemplateDay, getActiveTemplate, getPlanned, markAsRest, savePlanned, saveTemplateDay } from '../db/repos/plan';
import { deleteSession, getSession, updateSession } from '../db/repos/sessions';
import { fmtNumber } from '../domain/format';
import { REST_SPORT_ID, SPORTS, getSport } from '../domain/sports';
import { GOAL_METRIC_LABEL } from '../domain/stats';
import { formatLongDate, todayISO } from '../domain/time';
import type { Exercise, GoalMetric, GoalPeriod } from '../domain/types';
import { logManualSession } from './manualLog';

/**
 * Runs the actions the AI asks for (supabase/functions/_shared/actions.ts) on this
 * device's database. Every action is validated here, whoever asked for it
 * (the in-app coach after «Aplicar», or Claude through the connector).
 */

export type ActionInput = Record<string, unknown>;

export class ActionError extends Error {}

const WEEKDAYS = ['', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

// ── small validators ────────────────────────────────────────────────────────

const str = (v: unknown, field: string, max = 200, required = false): string | undefined => {
  if (v === undefined || v === null) {
    if (required) throw new ActionError(`Falta «${field}».`);
    return undefined;
  }
  if (typeof v !== 'string') throw new ActionError(`«${field}» debe ser texto.`);
  const t = v.trim();
  if (required && !t) throw new ActionError(`Falta «${field}».`);
  return t.slice(0, max);
};
const num = (v: unknown, field: string, min: number, max: number, required = false): number | undefined => {
  if (v === undefined || v === null) {
    if (required) throw new ActionError(`Falta «${field}».`);
    return undefined;
  }
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : v;
  if (typeof n !== 'number' || !Number.isFinite(n) || n < min || n > max) throw new ActionError(`«${field}» debe estar entre ${min} y ${max}.`);
  return n;
};
const isoDate = (v: unknown, field = 'date', required = true): string | undefined => {
  const s = str(v, field, 10, required);
  if (s === undefined) return undefined;
  if (!DATE_RE.test(s) || Number.isNaN(Date.parse(s))) throw new ActionError(`«${field}» debe ser una fecha AAAA-MM-DD.`);
  return s;
};
const clock = (v: unknown): string | null | undefined => {
  if (v === undefined) return undefined;
  if (v === null || v === '') return null;
  if (typeof v !== 'string' || !TIME_RE.test(v.trim())) throw new ActionError('La hora debe ser HH:MM.');
  return v.trim();
};
const sport = (v: unknown, required = false): string | undefined => {
  const s = str(v, 'sport_id', 60, required);
  if (s === undefined) return undefined;
  if (s === REST_SPORT_ID || SPORTS.some((x) => x.id === s) || s.startsWith('custom:')) return s;
  throw new ActionError(`Disciplina desconocida: «${s}».`);
};
const bool = (v: unknown) => v === true;

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

async function resolveExercise(ref: string, all: Exercise[]): Promise<Exercise> {
  const byId = all.find((e) => e.id === ref);
  if (byId) return byId;
  const f = fold(ref);
  const exact = all.filter((e) => fold(e.name) === f);
  if (exact.length === 1) return exact[0];
  const partial = all.filter((e) => fold(e.name).includes(f) || f.includes(fold(e.name)));
  if (partial.length === 1) return partial[0];
  const hint = (partial.length ? partial : all.filter((e) => f.split(' ').some((w) => w.length > 3 && fold(e.name).includes(w))))
    .slice(0, 6)
    .map((e) => e.name)
    .join(', ');
  throw new ActionError(`No encuentro el ejercicio «${ref}»${hint ? `. Parecidos: ${hint}` : ''}. Usa el nombre exacto o créalo con exercise_create.`);
}

async function plannedOrFail(id: unknown) {
  const p = await getPlanned(String(id ?? ''));
  if (!p) throw new ActionError('Esa actividad planificada ya no existe.');
  return p;
}
async function sessionOrFail(id: unknown) {
  const s = await getSession(String(id ?? ''));
  if (!s || s.status === 'discarded') throw new ActionError('Ese entrenamiento ya no existe.');
  return s;
}
async function routineOrFail(id: unknown) {
  const r = await getRoutine(String(id ?? ''));
  if (!r || r.routine.archived) throw new ActionError('Esa rutina ya no existe.');
  return r;
}

const day = (d: string) => formatLongDate(d);
const when = (date: string, t?: string | null) => `${day(date)}${t ? ` a las ${t}` : ''}`;

// ── description (for the confirmation card) ────────────────────────────────

/** One Spanish sentence saying exactly what will change. Throws ActionError if the action is invalid. */
export async function describeAction(name: string, input: ActionInput): Promise<string> {
  if (!ACTION_NAMES.has(name)) throw new ActionError(`Acción desconocida: ${name}`);
  const a = input ?? {};
  switch (name) {
    case 'plan_add': {
      const date = isoDate(a.date)!;
      if (bool(a.rest)) return `Planificar descanso el ${day(date)}.`;
      const sp = sport(a.sport_id) ?? 'strength';
      const routine = a.routine_id ? (await routineOrFail(a.routine_id)).routine.name : null;
      return `Planificar «${str(a.title, 'title', 80, true)}» (${getSport(sp).name}${a.duration_min ? `, ${fmtNumber(num(a.duration_min, 'duration_min', 1, 1440)!)} min` : ''}${routine ? `, rutina ${routine}` : ''}) el ${when(date, clock(a.time))}.`;
    }
    case 'plan_update': {
      const p = await plannedOrFail(a.id);
      const changes: string[] = [];
      const nd = isoDate(a.date, 'date', false);
      const nt = clock(a.time);
      if (nd && nd !== p.date) changes.push(`pasa al ${day(nd)}`);
      if (nt !== undefined && nt !== p.time) changes.push(nt ? `a las ${nt}` : 'sin hora');
      if (a.title !== undefined) changes.push(`título «${str(a.title, 'title', 80)}»`);
      if (a.sport_id !== undefined) changes.push(`disciplina ${getSport(sport(a.sport_id)!).name}`);
      if (a.duration_min !== undefined) changes.push(`${fmtNumber(num(a.duration_min, 'duration_min', 1, 1440)!)} min`);
      if (a.objective !== undefined) changes.push('nuevo objetivo');
      if (a.notes !== undefined) changes.push('notas nuevas');
      if (a.routine_id !== undefined) changes.push(a.routine_id ? `rutina ${(await routineOrFail(a.routine_id)).routine.name}` : 'sin rutina');
      if (!changes.length) throw new ActionError('No hay nada que cambiar.');
      return `«${p.title}» del ${day(p.date)}: ${changes.join(', ')}.`;
    }
    case 'plan_delete': {
      const p = await plannedOrFail(a.id);
      return `Quitar del plan «${p.title}» del ${day(p.date)}.`;
    }
    case 'plan_mark_rest': {
      const p = await plannedOrFail(a.id);
      if (p.sessionId) throw new ActionError('Esa actividad ya está hecha; no se puede convertir en descanso.');
      return `Cambiar «${p.title}» del ${day(p.date)} por descanso.`;
    }
    case 'template_set_day': {
      const wd = num(a.weekday, 'weekday', 1, 7, true)!;
      const title = bool(a.rest) ? 'Descanso' : str(a.title, 'title', 80, true);
      return `${a.id ? 'Cambiar' : 'Añadir'} en la plantilla de cada ${WEEKDAYS[wd]}: «${title}»${bool(a.rest) ? '' : ` (${getSport(sport(a.sport_id) ?? 'strength').name})`}.`;
    }
    case 'template_delete_day': {
      const tpl = await getActiveTemplate();
      const d = tpl?.days.find((x) => x.id === a.id);
      if (!d) throw new ActionError('Esa entrada de la plantilla ya no existe.');
      return `Quitar «${d.title}» de la plantilla de los ${WEEKDAYS[d.weekday]}.`;
    }
    case 'template_apply_week':
      return `Rellenar con la plantilla los días vacíos de la semana del ${day(isoDate(a.date)!)}.`;
    case 'session_log': {
      const date = isoDate(a.date)!;
      if (date > todayISO()) throw new ActionError('No se puede registrar un entrenamiento en el futuro; para eso, planifícalo.');
      const sp = sport(a.sport_id, true)!;
      const bits = [`${fmtNumber(num(a.minutes, 'minutes', 1, 1440, true)!)} min`];
      if (a.distance_km) bits.push(`${fmtNumber(num(a.distance_km, 'distance_km', 0, 500)!, 1)} km`);
      if (a.rounds) bits.push(`${num(a.rounds, 'rounds', 0, 100)} rounds`);
      if (a.rpe) bits.push(`esfuerzo ${num(a.rpe, 'rpe', 1, 10)}/10`);
      return `Registrar «${str(a.title, 'title', 80) || getSport(sp).name}» hecho el ${when(date, clock(a.time))}: ${bits.join(', ')}.`;
    }
    case 'session_update': {
      const s = await sessionOrFail(a.id);
      const changes: string[] = [];
      if (a.title !== undefined) changes.push(`título «${str(a.title, 'title', 80)}»`);
      if (a.notes !== undefined) changes.push('notas nuevas');
      if (a.rpe !== undefined) changes.push(a.rpe === null ? 'sin esfuerzo' : `esfuerzo ${num(a.rpe, 'rpe', 1, 10)}/10`);
      if (a.duration_min !== undefined) changes.push(`${fmtNumber(num(a.duration_min, 'duration_min', 1, 1440)!)} min`);
      if (!changes.length) throw new ActionError('No hay nada que cambiar.');
      return `Corregir «${s.title}» del ${day(localDate(s.startedAt))}: ${changes.join(', ')}.`;
    }
    case 'session_delete': {
      const s = await sessionOrFail(a.id);
      return `Borrar el entrenamiento «${s.title}» del ${day(localDate(s.startedAt))}, con sus datos. No se puede deshacer.`;
    }
    case 'routine_save': {
      const items = await routineItems(a.exercises);
      const nameR = str(a.name, 'name', 60, true);
      if (a.id) {
        const r = await routineOrFail(a.id);
        return `Reescribir la rutina «${r.routine.name}»${nameR !== r.routine.name ? ` (pasa a llamarse «${nameR}»)` : ''}: ${items.summary}.`;
      }
      return `Crear la rutina «${nameR}»: ${items.summary}.`;
    }
    case 'routine_delete': {
      const r = await routineOrFail(a.id);
      return `Archivar la rutina «${r.routine.name}».`;
    }
    case 'exercise_create': {
      const n = str(a.name, 'name', 60, true)!;
      const g = str(a.muscle_group, 'muscle_group', 20, true)!;
      if (!(MUSCLE_GROUPS as readonly string[]).includes(g)) throw new ActionError(`Grupo muscular desconocido: ${g}.`);
      const all = await listExercises({ includeArchived: false });
      if (all.some((e) => fold(e.name) === fold(n))) throw new ActionError(`Ya existe un ejercicio llamado «${n}».`);
      return `Añadir el ejercicio «${n}» a la biblioteca.`;
    }
    case 'goal_save': {
      const g = goalFrom(a);
      const unit = GOAL_METRIC_LABEL[g.metric].unit;
      const text = `${g.label}: ${fmtNumber(g.target)}${unit ? ` ${unit}` : ''} por ${g.period === 'week' ? 'semana' : 'mes'}`;
      if (a.id) {
        const cur = (await listGoals(false)).find((x) => x.id === a.id);
        if (!cur) throw new ActionError('Ese objetivo ya no existe.');
        return `Cambiar el objetivo «${cur.label}» → ${text}.`;
      }
      return `Nuevo objetivo · ${text}.`;
    }
    case 'goal_delete': {
      const cur = (await listGoals(false)).find((x) => x.id === a.id);
      if (!cur) throw new ActionError('Ese objetivo ya no existe.');
      return `Borrar el objetivo «${cur.label}».`;
    }
    case 'profile_update': {
      const changes: string[] = [];
      if (a.name !== undefined) changes.push(`nombre «${str(a.name, 'name', 40)}»`);
      if (a.height_cm !== undefined) changes.push(`altura ${fmtNumber(num(a.height_cm, 'height_cm', 120, 230)!)} cm`);
      if (a.birth_date !== undefined) changes.push(a.birth_date ? `nacimiento ${isoDate(a.birth_date, 'birth_date')}` : 'sin fecha de nacimiento');
      if (a.training_preferences !== undefined) changes.push('preferencias de entrenamiento nuevas');
      if (!changes.length) throw new ActionError('No hay nada que cambiar.');
      return `Perfil: ${changes.join(', ')}.`;
    }
    case 'body_weight_log': {
      const date = isoDate(a.date)!;
      if (date > todayISO()) throw new ActionError('No se puede apuntar un peso en el futuro.');
      return `Apuntar ${fmtNumber(num(a.weight_kg, 'weight_kg', 30, 300, true)!, 1)} kg el ${day(date)}.`;
    }
  }
  throw new ActionError(`Acción desconocida: ${name}`);
}

// ── execution ──────────────────────────────────────────────────────────────

/** Applies the action. Returns a short Spanish result for the AI and the person. */
export async function executeAction(name: string, input: ActionInput): Promise<string> {
  const summary = await describeAction(name, input); // validates
  const a = input ?? {};
  switch (name) {
    case 'plan_add': {
      const rest = bool(a.rest);
      const id = await savePlanned({
        date: isoDate(a.date)!,
        time: rest ? null : (clock(a.time) ?? null),
        sportId: rest ? REST_SPORT_ID : (sport(a.sport_id) ?? 'strength'),
        title: rest ? 'Descanso' : str(a.title, 'title', 80, true)!,
        durationMin: rest ? null : (num(a.duration_min, 'duration_min', 1, 1440) ?? null),
        description: '',
        objective: str(a.objective, 'objective', 200) ?? '',
        routineId: rest ? null : ((a.routine_id as string | undefined) ?? null),
        notes: str(a.notes, 'notes', 500) ?? '',
        isRest: rest,
      });
      return `Hecho. ${summary} (id ${id})`;
    }
    case 'plan_update': {
      const p = await plannedOrFail(a.id);
      await savePlanned({
        ...p,
        date: isoDate(a.date, 'date', false) ?? p.date,
        time: clock(a.time) === undefined ? p.time : (clock(a.time) ?? null),
        sportId: sport(a.sport_id) ?? p.sportId,
        title: str(a.title, 'title', 80) ?? p.title,
        durationMin: a.duration_min !== undefined ? (num(a.duration_min, 'duration_min', 1, 1440) ?? null) : p.durationMin,
        objective: str(a.objective, 'objective', 200) ?? p.objective,
        notes: str(a.notes, 'notes', 500) ?? p.notes,
        routineId: a.routine_id !== undefined ? ((a.routine_id as string | null) ?? null) : p.routineId,
      });
      return `Hecho. ${summary}`;
    }
    case 'plan_delete':
      await deletePlanned(String(a.id));
      return `Hecho. ${summary}`;
    case 'plan_mark_rest':
      await markAsRest(String(a.id));
      return `Hecho. ${summary}`;
    case 'template_set_day': {
      const tpl = await getActiveTemplate();
      if (!tpl) throw new ActionError('No hay plantilla semanal activa.');
      const rest = bool(a.rest);
      if (a.id && !tpl.days.some((d) => d.id === a.id)) throw new ActionError('Esa entrada de la plantilla ya no existe.');
      await saveTemplateDay({
        id: (a.id as string | undefined) ?? undefined,
        templateId: tpl.template.id,
        weekday: num(a.weekday, 'weekday', 1, 7, true)!,
        sportId: rest ? REST_SPORT_ID : (sport(a.sport_id) ?? 'strength'),
        title: rest ? 'Descanso' : str(a.title, 'title', 80, true)!,
        routineId: rest ? null : ((a.routine_id as string | null | undefined) ?? null),
        time: rest ? null : (clock(a.time) ?? null),
        durationMin: rest ? null : (num(a.duration_min, 'duration_min', 1, 1440) ?? null),
        objective: str(a.objective, 'objective', 200) ?? '',
        isRest: rest,
      });
      return `Hecho. ${summary}`;
    }
    case 'template_delete_day':
      await deleteTemplateDay(String(a.id));
      return `Hecho. ${summary}`;
    case 'template_apply_week': {
      const n = await applyTemplateToWeek(isoDate(a.date)!);
      return n ? `Hecho. Se han planificado ${n} actividades.` : 'No había días vacíos que rellenar esa semana.';
    }
    case 'session_log': {
      if (a.planned_id) await plannedOrFail(a.planned_id);
      const id = await logManualSession({
        sportId: sport(a.sport_id, true)!,
        title: str(a.title, 'title', 80),
        date: isoDate(a.date)!,
        time: clock(a.time) ?? null,
        minutes: num(a.minutes, 'minutes', 1, 1440, true)!,
        distanceKm: num(a.distance_km, 'distance_km', 0, 500) ?? null,
        rounds: num(a.rounds, 'rounds', 0, 100) ?? null,
        rpe: num(a.rpe, 'rpe', 1, 10) ?? null,
        notes: str(a.notes, 'notes', 500) ?? '',
        plannedId: (a.planned_id as string | undefined) ?? null,
      });
      return `Hecho. ${summary} (id ${id})`;
    }
    case 'session_update': {
      const s = await sessionOrFail(a.id);
      const minutesNew = num(a.duration_min, 'duration_min', 1, 1440);
      await updateSession(s.id, {
        title: str(a.title, 'title', 80) ?? s.title,
        notes: a.notes !== undefined ? (str(a.notes, 'notes', 1000) ?? '') : s.notes,
        rpe: a.rpe !== undefined ? (a.rpe === null ? null : num(a.rpe, 'rpe', 1, 10)!) : s.rpe,
        durationSeconds: minutesNew !== undefined ? Math.round(minutesNew * 60) : s.durationSeconds,
      });
      return `Hecho. ${summary}`;
    }
    case 'session_delete':
      await deleteSession(String(a.id));
      return `Hecho. ${summary}`;
    case 'routine_save': {
      const items = await routineItems(a.exercises);
      if (a.id) await routineOrFail(a.id);
      const id = await saveRoutine({ id: (a.id as string | undefined) ?? undefined, name: str(a.name, 'name', 60, true)!, description: str(a.description, 'description', 300) ?? '' }, items.rows);
      return `Hecho. ${summary} (id ${id})`;
    }
    case 'routine_delete':
      await archiveRoutine(String(a.id));
      return `Hecho. ${summary}`;
    case 'exercise_create': {
      const id = await saveExercise({
        name: str(a.name, 'name', 60, true)!,
        muscleGroup: String(a.muscle_group),
        equipment: str(a.equipment, 'equipment', 40) ?? '',
        mechanics: a.mechanics === 'compound' ? 'compound' : 'isolation',
        bodyweight: bool(a.bodyweight),
        unilateral: false,
        assisted: false,
        timed: bool(a.timed),
        notes: '',
        custom: true,
        archived: false,
      });
      return `Hecho. ${summary} (id ${id})`;
    }
    case 'goal_save': {
      const g = goalFrom(a);
      const id = await saveGoal({ id: (a.id as string | undefined) ?? undefined, ...g });
      return `Hecho. ${summary} (id ${id})`;
    }
    case 'goal_delete':
      await deleteGoal(String(a.id));
      return `Hecho. ${summary}`;
    case 'profile_update': {
      const p = await getProfile();
      await saveProfile({
        name: str(a.name, 'name', 40) ?? p.name,
        heightCm: num(a.height_cm, 'height_cm', 120, 230) ?? p.heightCm,
        birthDate: a.birth_date !== undefined ? (a.birth_date ? isoDate(a.birth_date, 'birth_date')! : null) : p.birthDate,
        trainingPreferences: a.training_preferences !== undefined ? (str(a.training_preferences, 'training_preferences', 1000) ?? '') : p.trainingPreferences,
      });
      return `Hecho. ${summary}`;
    }
    case 'body_weight_log': {
      await saveMeasurement({ date: isoDate(a.date)!, weightKg: num(a.weight_kg, 'weight_kg', 30, 300, true)!, waistCm: null, chestCm: null, armCm: null, thighCm: null, hipCm: null, notes: '' });
      return `Hecho. ${summary}`;
    }
  }
  throw new ActionError(`Acción desconocida: ${name}`);
}

// ── helpers ────────────────────────────────────────────────────────────────

function localDate(ms: number) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function routineItems(raw: unknown) {
  if (!Array.isArray(raw) || raw.length === 0) throw new ActionError('La rutina necesita al menos un ejercicio.');
  if (raw.length > 20) throw new ActionError('Máximo 20 ejercicios por rutina.');
  const all = await listExercises({ includeArchived: false });
  const rows = [];
  const parts: string[] = [];
  for (const [i, it] of raw.entries()) {
    if (!it || typeof it !== 'object') throw new ActionError(`Ejercicio ${i + 1} no válido.`);
    const o = it as Record<string, unknown>;
    const ex = await resolveExercise(str(o.exercise, 'exercise', 80, true)!, all);
    const sets = num(o.sets, 'sets', 1, 10, true)!;
    const lo = num(o.rep_min, 'rep_min', 1, 300, true)!;
    const hi = num(o.rep_max, 'rep_max', 1, 300, true)!;
    if (hi < lo) throw new ActionError(`En «${ex.name}», rep_max no puede ser menor que rep_min.`);
    rows.push({
      exerciseId: ex.id,
      position: i,
      sets: Math.round(sets),
      repMin: Math.round(lo),
      repMax: Math.round(hi),
      targetRir: Math.round(num(o.target_rir, 'target_rir', 0, 5) ?? 2),
      restSeconds: Math.round(num(o.rest_seconds, 'rest_seconds', 0, 900) ?? 120),
      supersetGroup: null,
      notes: str(o.notes, 'notes', 200) ?? '',
    });
    parts.push(`${ex.name} ${Math.round(sets)}×${lo === hi ? lo : `${lo}-${hi}`}`);
  }
  return { rows, summary: parts.join(', ') };
}

function goalFrom(a: ActionInput): { period: GoalPeriod; metric: GoalMetric; scope: string | null; target: number; label: string; active: boolean } {
  const period = a.period === 'month' ? 'month' : a.period === 'week' ? 'week' : null;
  if (!period) throw new ActionError('«period» debe ser week o month.');
  const metric = String(a.metric ?? '');
  if (!(GOAL_METRICS as readonly string[]).includes(metric)) throw new ActionError(`Métrica desconocida: ${metric}.`);
  const target = num(a.target, 'target', 0.1, 100000, true)!;
  const scope = (a.scope as string | null | undefined) ?? null;
  const label = str(a.label, 'label', 60) || `${GOAL_METRIC_LABEL[metric as GoalMetric].label}${scope ? ` · ${getSport(scope).name}` : ''}`;
  return { period, metric: metric as GoalMetric, scope, target, label, active: a.active === undefined ? true : bool(a.active) };
}

/** Day of a timestamp in local time, for the AI context. */
export { localDate };
