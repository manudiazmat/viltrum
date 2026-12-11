import { getDb } from '../db/client';
import { listMeasurements } from '../db/repos/body';
import { getProfile } from '../db/repos/core';
import { listCustomActivities, listExercises, listRoutines, getRoutine } from '../db/repos/library';
import { getActiveTemplate, listPlanned } from '../db/repos/plan';
import { listRecords, listSessions, sessionFacts } from '../db/repos/sessions';
import { fmtNumber } from '../domain/format';
import { SPORTS, getSport } from '../domain/sports';
import { GOAL_METRIC_LABEL } from '../domain/stats';
import { addDays, ageFrom, todayISO } from '../domain/time';
import { localDate } from './coachActions';
import { myStreak } from './streaks';
import { loadWeek } from './week';

/**
 * Structured picture of the person's training, with ids, for the AI.
 * The in-app coach receives it as text; the Claude connector reads it as JSON
 * from the server (only when the person turned the connector on).
 * Never included: GPS points, routes, photos, measurements other than weight.
 */
export interface TrainingSnapshot {
  version: 1;
  generatedAt: string;
  today: string;
  profile: { name: string; age: number | null; heightCm: number; startWeightKg: number | null; birthDate: string | null; trainingPreferences: string };
  streak: { days: number; trained: number; todayDone: boolean };
  sports: { id: string; name: string; category: string }[];
  sessions: { id: string; date: string; time: string; sportId: string; sport: string; title: string; minutes: number; distanceKm: number | null; volumeKg: number | null; rounds: number | null; rpe: number | null; notes: string; plannedId: string | null; exercises?: string[] }[];
  plan: { id: string; date: string; time: string | null; sportId: string; sport: string; title: string; minutes: number | null; objective: string; notes: string; routineId: string | null; rest: boolean; done: boolean }[];
  template: { id: string; weekday: number; sportId: string; title: string; time: string | null; minutes: number | null; routineId: string | null; rest: boolean }[];
  routines: { id: string; name: string; description: string; exercises: { exercise: string; exerciseId: string; sets: number; repMin: number; repMax: number; restSeconds: number; targetRir: number }[] }[];
  exercises: { id: string; name: string; group: string }[];
  goals: { id: string; period: string; metric: string; scope: string | null; target: number; label: string; value: number; met: boolean }[];
  bodyWeight: { date: string; weightKg: number }[];
  records: { label: string; value: number; kind: string; date: string }[];
}

const SESSION_DAYS = 365;
const DETAIL_DAYS = 56;

export async function buildSnapshot(today = todayISO()): Promise<TrainingSnapshot> {
  const db = await getDb();
  const p = await getProfile();
  const s = await myStreak(today);
  const from = addDays(today, -SESSION_DAYS);
  const [sessions, facts, customs, plan, tpl, routines, exercises, week, measures, records] = await Promise.all([
    listSessions({ from, to: today }),
    sessionFacts(from, today),
    listCustomActivities(),
    listPlanned(addDays(today, -28), addDays(today, 56)),
    getActiveTemplate(),
    listRoutines(),
    listExercises({ includeArchived: false }),
    loadWeek(today),
    listMeasurements(),
    listRecords(),
  ]);
  const factById = new Map(facts.map((f) => [f.id, f]));
  const exName = new Map(exercises.map((e) => [e.id, e.name]));

  // Strength detail for the last weeks: per exercise, number of sets and the best set.
  const detailFrom = addDays(today, -DETAIL_DAYS);
  const strengthIds = sessions.filter((x) => x.category === 'strength' && localDate(x.startedAt) >= detailFrom).map((x) => x.id);
  const setsBySession = new Map<string, string[]>();
  if (strengthIds.length) {
    const ph = strengthIds.map(() => '?').join(',');
    const rows = await db.getAllAsync<{ session_id: string; exercise_id: string; weight_kg: number | null; reps: number | null; duration_seconds: number | null; kind: string }>(
      `SELECT session_id, exercise_id, weight_kg, reps, duration_seconds, kind FROM training_sets WHERE completed = 1 AND session_id IN (${ph}) ORDER BY set_index`,
      ...strengthIds,
    );
    const agg = new Map<string, { sets: number; best: string; bestScore: number }>();
    for (const r of rows) {
      if (r.kind === 'warmup') continue;
      const k = `${r.session_id}|${r.exercise_id}`;
      const cur = agg.get(k) ?? { sets: 0, best: '', bestScore: -1 };
      cur.sets++;
      const score = (r.weight_kg ?? 0) * 1000 + (r.reps ?? 0) + (r.duration_seconds ?? 0);
      if (score > cur.bestScore) {
        cur.bestScore = score;
        cur.best = r.duration_seconds ? `${r.duration_seconds} s` : `${r.weight_kg ? `${fmtNumber(r.weight_kg, 1)} kg × ` : ''}${r.reps ?? 0}`;
      }
      agg.set(k, cur);
    }
    for (const [k, v] of agg) {
      const [sid, eid] = k.split('|');
      (setsBySession.get(sid) ?? setsBySession.set(sid, []).get(sid)!).push(`${exName.get(eid) ?? eid}: ${v.sets} series, mejor ${v.best}`);
    }
  }

  const sportsList = [...SPORTS.map((x) => ({ id: x.id, name: x.name, category: x.category })), ...customs.filter((c) => !c.archived).map((c) => ({ id: `custom:${c.id}`, name: c.name, category: c.category }))];
  const sportName = (id: string) => sportsList.find((x) => x.id === id)?.name ?? getSport(id).name;

  const fullRoutines = await Promise.all(routines.map((r) => getRoutine(r.id)));

  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    today,
    profile: { name: p.name, age: ageFrom(p.birthDate, today), heightCm: p.heightCm, startWeightKg: p.startWeightKg, birthDate: p.birthDate, trainingPreferences: p.trainingPreferences },
    streak: { days: s.days, trained: s.trained, todayDone: s.todayDone },
    sports: sportsList,
    sessions: sessions.slice(0, 600).map((x) => {
      const f = factById.get(x.id);
      const d = new Date(x.startedAt);
      return {
        id: x.id,
        date: localDate(x.startedAt),
        time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
        sportId: x.sportId,
        sport: sportName(x.sportId),
        title: x.title,
        minutes: Math.round(x.durationSeconds / 60),
        distanceKm: f?.distanceM ? Math.round(f.distanceM / 100) / 10 : null,
        volumeKg: f?.volumeKg ? Math.round(f.volumeKg) : null,
        rounds: f?.rounds || null,
        rpe: x.rpe,
        notes: x.notes.slice(0, 200),
        plannedId: x.plannedId,
        ...(setsBySession.has(x.id) ? { exercises: setsBySession.get(x.id) } : {}),
      };
    }),
    plan: plan.map((a) => ({ id: a.id, date: a.date, time: a.time, sportId: a.sportId, sport: a.isRest ? 'Descanso' : sportName(a.sportId), title: a.title, minutes: a.durationMin, objective: a.objective, notes: a.notes, routineId: a.routineId, rest: a.isRest, done: !!a.sessionId })),
    template: (tpl?.days ?? []).map((d) => ({ id: d.id, weekday: d.weekday, sportId: d.sportId, title: d.title, time: d.time, minutes: d.durationMin, routineId: d.routineId, rest: d.isRest })),
    routines: fullRoutines.filter(Boolean).map((r) => ({
      id: r!.routine.id,
      name: r!.routine.name,
      description: r!.routine.description,
      exercises: r!.items.map((it) => ({ exercise: exName.get(it.exerciseId) ?? it.exerciseId, exerciseId: it.exerciseId, sets: it.sets, repMin: it.repMin, repMax: it.repMax, restSeconds: it.restSeconds, targetRir: it.targetRir })),
    })),
    exercises: exercises.map((e) => ({ id: e.id, name: e.name, group: e.muscleGroup })),
    goals: week.goals.map((g) => ({ id: g.goal.id, period: g.goal.period, metric: g.goal.metric, scope: g.goal.scope, target: g.goal.target, label: g.goal.label, value: Math.round(g.value * 10) / 10, met: g.met })),
    bodyWeight: measures
      .filter((m) => m.weightKg)
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .slice(0, 30)
      .map((m) => ({ date: m.date, weightKg: m.weightKg! })),
    records: records.slice(0, 40).map((r) => ({ label: r.label, value: r.value, kind: r.kind, date: localDate(r.achievedAt) })),
  };
}

const WD = ['', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];

/** Compact Spanish text of the snapshot for the in-app coach (recent weeks only). */
export function snapshotText(s: TrainingSnapshot, maxChars = 15000): string {
  const L: string[] = [];
  const p = s.profile;
  L.push(`Hoy: ${s.today} (${WD[((new Date(s.today + 'T12:00').getDay() + 6) % 7) + 1]}).`);
  L.push(`Persona: ${p.name || 'sin nombre'}${p.age !== null ? `, ${p.age} años` : ''}, ${fmtNumber(p.heightCm)} cm${s.bodyWeight[0] ? `, ${fmtNumber(s.bodyWeight[0].weightKg, 1)} kg (${s.bodyWeight[0].date})` : p.startWeightKg ? `, peso inicial ${fmtNumber(p.startWeightKg, 1)} kg` : ''}.`);
  if (p.trainingPreferences.trim()) L.push(`Preferencias y notas: ${p.trainingPreferences.trim()}`);
  L.push(s.streak.days ? `Racha: ${s.streak.days} días (${s.streak.trained} entrenos)${s.streak.todayDone ? '' : ', hoy aún pendiente'}.` : 'Racha: ninguna ahora mismo.');

  const since = addDays(s.today, -27);
  const recent = s.sessions.filter((x) => x.date >= since);
  L.push(`\nEntrenamientos de los últimos 28 días (${recent.length}) [id · fecha · disciplina · título · datos]:`);
  for (const x of recent.slice(0, 45)) {
    const bits = [`${x.minutes} min`];
    if (x.distanceKm) bits.push(`${fmtNumber(x.distanceKm, 1)} km`);
    if (x.volumeKg) bits.push(`volumen ${fmtNumber(x.volumeKg)} kg`);
    if (x.rounds) bits.push(`${x.rounds} rounds`);
    if (x.rpe) bits.push(`esfuerzo ${x.rpe}/10`);
    L.push(`- ${x.id} · ${x.date} ${x.time} · ${x.sport} · «${x.title}» · ${bits.join(', ')}${x.notes ? ` · nota: ${x.notes}` : ''}`);
    for (const e of x.exercises ?? []) L.push(`    · ${e}`);
  }
  if (!recent.length) L.push('- Ninguno.');
  const older = s.sessions.length - recent.length;
  if (older > 0) L.push(`(Hay ${older} entrenamientos más antiguos en el último año.)`);

  L.push('\nPlan (de hace 7 días a 4 semanas vista) [id · fecha · qué]:');
  const plan = s.plan.filter((a) => a.date >= addDays(s.today, -7) && a.date <= addDays(s.today, 28));
  for (const a of plan) L.push(`- ${a.id} · ${a.date}${a.time ? ` ${a.time}` : ''} · ${a.rest ? 'Descanso' : `${a.sport} «${a.title}»${a.minutes ? `, ${a.minutes} min` : ''}${a.routineId ? `, rutina ${a.routineId}` : ''}${a.objective ? `, objetivo: ${a.objective}` : ''}`}${a.done ? ' (hecho)' : ''}`);
  if (!plan.length) L.push('- Nada planificado.');

  L.push('\nPlantilla semanal [id · día · qué]:');
  for (const d of [...s.template].sort((a, b) => a.weekday - b.weekday)) L.push(`- ${d.id} · ${WD[d.weekday]} · ${d.rest ? 'Descanso' : `${getSport(d.sportId).name} «${d.title}»${d.minutes ? `, ${d.minutes} min` : ''}${d.routineId ? `, rutina ${d.routineId}` : ''}`}`);
  if (!s.template.length) L.push('- Vacía.');

  L.push('\nRutinas de fuerza [id · nombre · ejercicios]:');
  for (const r of s.routines) L.push(`- ${r.id} · ${r.name}: ${r.exercises.map((e) => `${e.exercise} ${e.sets}×${e.repMin === e.repMax ? e.repMin : `${e.repMin}-${e.repMax}`}`).join('; ')}`);

  L.push('\nObjetivos [id · objetivo · progreso]:');
  for (const g of s.goals) L.push(`- ${g.id} · ${g.label} (${g.period === 'week' ? 'semanal' : 'mensual'}): ${fmtNumber(g.value, 1)} de ${fmtNumber(g.target)}${GOAL_METRIC_LABEL[g.metric as keyof typeof GOAL_METRIC_LABEL]?.unit ? ` ${GOAL_METRIC_LABEL[g.metric as keyof typeof GOAL_METRIC_LABEL].unit}` : ''}${g.met ? ' (cumplido)' : ''}`);
  if (!s.goals.length) L.push('- Ninguno.');

  if (s.records.length) L.push(`\nRécords recientes: ${s.records.slice(0, 12).map((r) => `${r.label} (${r.date})`).join('; ')}`);
  L.push(`\nEjercicios de la biblioteca (usa estos nombres en las rutinas): ${s.exercises.map((e) => e.name).join(', ')}`);
  const custom = s.sports.filter((x) => x.id.startsWith('custom:'));
  if (custom.length) L.push(`Actividades personalizadas: ${custom.map((c) => `${c.id} (${c.name})`).join(', ')}`);

  let out = L.join('\n');
  if (out.length > maxChars) out = `${out.slice(0, maxChars - 40)}\n[…recortado por longitud]`;
  return out;
}
