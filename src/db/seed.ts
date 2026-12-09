import type { SQLiteDatabase } from 'expo-sqlite';
import { DEFAULT_SETTINGS } from '../domain/defaults';
import { addDays, startOfWeek, todayISO } from '../domain/time';

/**
 * Initial data: exercise library, the three routines from the brief, the
 * weekly template, a few weekly goals and HIIT protocols.
 * Ids are stable strings so backups from different devices merge cleanly and
 * seeding can be re-run safely (INSERT OR IGNORE).
 */

const GROUPS: [string, string][] = [
  ['chest', 'Pecho'],
  ['back', 'Espalda'],
  ['shoulders', 'Hombro'],
  ['biceps', 'Bíceps'],
  ['triceps', 'Tríceps'],
  ['quads', 'Cuádriceps'],
  ['hamstrings', 'Isquiosurales'],
  ['glutes', 'Glúteo'],
  ['calves', 'Gemelo'],
  ['core', 'Core'],
  ['forearms', 'Antebrazo'],
  ['fullbody', 'Cuerpo completo'],
];

type ExSeed = [id: string, name: string, group: string, equipment: string, mechanics: 'compound' | 'isolation', flags?: { bw?: boolean; uni?: boolean; assisted?: boolean; timed?: boolean }];

const EXERCISES: ExSeed[] = [
  ['bench-press', 'Press banca con barra', 'chest', 'Barra', 'compound'],
  ['incline-db-press', 'Press inclinado con mancuernas', 'chest', 'Mancuernas', 'compound'],
  ['pec-deck', 'Pec deck', 'chest', 'Máquina', 'isolation'],
  ['cable-fly', 'Cruce de poleas', 'chest', 'Polea', 'isolation'],
  ['machine-chest-press', 'Press de pecho en máquina', 'chest', 'Máquina', 'compound'],
  ['push-up', 'Flexiones', 'chest', 'Peso corporal', 'compound', { bw: true }],
  ['dips', 'Fondos en paralelas', 'triceps', 'Peso corporal', 'compound', { bw: true }],

  ['lat-pulldown-neutral', 'Jalón al pecho agarre neutro', 'back', 'Polea', 'compound'],
  ['lat-pulldown-wide', 'Jalón al pecho agarre amplio', 'back', 'Polea', 'compound'],
  ['seated-cable-row', 'Remo sentado en polea', 'back', 'Polea', 'compound'],
  ['chest-supported-row', 'Remo con pecho apoyado', 'back', 'Máquina', 'compound'],
  ['one-arm-db-row', 'Remo a una mano con mancuerna', 'back', 'Mancuerna', 'compound', { uni: true }],
  ['pull-up', 'Dominadas', 'back', 'Peso corporal', 'compound', { bw: true }],
  ['assisted-pull-up', 'Dominadas asistidas en máquina', 'back', 'Máquina', 'compound', { assisted: true }],
  ['deadlift', 'Peso muerto', 'back', 'Barra', 'compound'],

  ['machine-shoulder-press', 'Press de hombros en máquina', 'shoulders', 'Máquina', 'compound'],
  ['overhead-press', 'Press militar con barra', 'shoulders', 'Barra', 'compound'],
  ['cable-lateral-raise', 'Elevaciones laterales en polea', 'shoulders', 'Polea', 'isolation', { uni: true }],
  ['db-lateral-raise', 'Elevaciones laterales con mancuernas', 'shoulders', 'Mancuernas', 'isolation'],
  ['reverse-pec-deck', 'Pájaros en máquina', 'shoulders', 'Máquina', 'isolation'],
  ['face-pull', 'Face pull', 'shoulders', 'Polea', 'isolation'],

  ['db-curl', 'Curl de bíceps con mancuernas', 'biceps', 'Mancuernas', 'isolation'],
  ['hammer-curl', 'Curl martillo', 'biceps', 'Mancuernas', 'isolation'],
  ['preacher-curl', 'Curl en banco Scott', 'biceps', 'Máquina', 'isolation'],
  ['cable-pushdown', 'Extensión de tríceps en polea', 'triceps', 'Polea', 'isolation'],
  ['overhead-cable-extension', 'Extensión de tríceps sobre la cabeza en polea', 'triceps', 'Polea', 'isolation'],

  ['leg-press', 'Prensa', 'quads', 'Máquina', 'compound'],
  ['back-squat', 'Sentadilla con barra', 'quads', 'Barra', 'compound'],
  ['hack-squat', 'Sentadilla hack', 'quads', 'Máquina', 'compound'],
  ['leg-extension', 'Extensión de cuádriceps', 'quads', 'Máquina', 'isolation'],
  ['bulgarian-split-squat', 'Sentadilla búlgara', 'quads', 'Mancuernas', 'compound', { uni: true }],
  ['walking-lunge', 'Zancadas', 'quads', 'Mancuernas', 'compound', { uni: true }],
  ['romanian-deadlift', 'Peso muerto rumano', 'hamstrings', 'Barra', 'compound'],
  ['seated-leg-curl', 'Curl femoral sentado', 'hamstrings', 'Máquina', 'isolation'],
  ['hip-thrust', 'Hip thrust', 'glutes', 'Barra', 'compound'],
  ['machine-calf-raise', 'Gemelos en máquina', 'calves', 'Máquina', 'isolation'],

  ['cable-crunch', 'Crunch en polea', 'core', 'Polea', 'isolation'],
  ['plank', 'Plancha', 'core', 'Peso corporal', 'isolation', { bw: true, timed: true }],
  ['hanging-leg-raise', 'Elevación de piernas colgado', 'core', 'Peso corporal', 'isolation', { bw: true }],
  ['farmer-walk', 'Paseo del granjero', 'forearms', 'Mancuernas', 'compound', { timed: true }],
];

type RoutineSeed = { id: string; name: string; description: string; items: [exerciseId: string, sets: number, min: number, max: number][] };

export const ROUTINES: RoutineSeed[] = [
  {
    id: 'routine-upper-a',
    name: 'Torso A',
    description: 'Empuje horizontal y tracción vertical. Prioridad: press banca.',
    items: [
      ['bench-press', 3, 6, 8],
      ['lat-pulldown-neutral', 3, 8, 12],
      ['incline-db-press', 3, 8, 10],
      ['seated-cable-row', 3, 8, 12],
      ['cable-lateral-raise', 3, 12, 15],
      ['db-curl', 2, 10, 12],
      ['cable-pushdown', 2, 10, 12],
    ],
  },
  {
    id: 'routine-lower',
    name: 'Pierna',
    description: 'Cuádriceps, cadena posterior y core.',
    items: [
      ['leg-press', 3, 8, 12],
      ['romanian-deadlift', 3, 8, 10],
      ['leg-extension', 2, 10, 15],
      ['seated-leg-curl', 3, 10, 12],
      ['machine-calf-raise', 3, 12, 15],
      ['cable-crunch', 3, 12, 15],
      ['plank', 2, 30, 45],
    ],
  },
  {
    id: 'routine-upper-b',
    name: 'Torso B',
    description: 'Empuje vertical y tracción horizontal. Más volumen de hombro.',
    items: [
      ['machine-shoulder-press', 3, 8, 10],
      ['chest-supported-row', 3, 8, 12],
      ['pec-deck', 3, 10, 15],
      ['lat-pulldown-wide', 3, 10, 12],
      ['db-lateral-raise', 3, 12, 20],
      ['hammer-curl', 3, 10, 12],
      ['overhead-cable-extension', 3, 10, 12],
      ['reverse-pec-deck', 2, 12, 15],
    ],
  },
];

type DaySeed = [weekday: number, sportId: string, title: string, routineId: string | null, durationMin: number | null, objective: string, isRest: boolean];

export const TEMPLATE_DAYS: DaySeed[] = [
  [1, 'strength', 'Torso A', 'routine-upper-a', 75, 'Pecho, espalda y brazos.', false],
  [2, 'boxing', 'Boxeo', null, 60, 'Técnica y saco: 8 rounds de 3 minutos.', false],
  [3, 'active-recovery', 'Recuperación activa', null, 30, 'Movilidad de cadera y columna torácica.', false],
  [4, 'strength', 'Pierna', 'routine-lower', 70, 'Piernas y glúteos.', false],
  [5, 'rest', 'Descanso o cardio suave', null, null, 'Opcional: 30 min de cardio suave.', true],
  [6, 'strength', 'Torso B', 'routine-upper-b', 75, 'Hombros y espalda.', false],
  [7, 'rest', 'Descanso', null, null, 'Recuperar.', true],
];

const EXERCISE_BY_ID = new Map(EXERCISES.map((e) => [e[0], e]));

export async function seedDatabase(db: SQLiteDatabase) {
  const seeded = await db.getFirstAsync<{ value: string }>("SELECT value FROM app_settings WHERE key = 'seeded'");
  if (seeded) return;
  const now = Date.now();

  await db.withTransactionAsync(async () => {
    await db.runAsync('INSERT OR IGNORE INTO user_profile (id, name, height_cm, created_at) VALUES (1, ?, 175, ?)', '', now);

    for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
      await db.runAsync('INSERT OR IGNORE INTO app_settings (key, value) VALUES (?, ?)', key, JSON.stringify(value));
    }

    for (const [i, [id, name]] of GROUPS.entries()) {
      await db.runAsync('INSERT OR IGNORE INTO exercise_categories (id, name, position) VALUES (?, ?, ?)', id, name, i);
    }

    for (const [id, name, group, equipment, mechanics, f] of EXERCISES) {
      await db.runAsync(
        'INSERT OR IGNORE INTO exercises (id, name, muscle_group, equipment, mechanics, bodyweight, unilateral, assisted, timed) VALUES (?,?,?,?,?,?,?,?,?)',
        id, name, group, equipment, mechanics, f?.bw ? 1 : 0, f?.uni ? 1 : 0, f?.assisted ? 1 : 0, f?.timed ? 1 : 0,
      );
    }

    for (const [ri, r] of ROUTINES.entries()) {
      await db.runAsync('INSERT OR IGNORE INTO workout_routines (id, name, description, position, updated_at) VALUES (?,?,?,?,?)', r.id, r.name, r.description, ri, now);
      for (const [pi, [exId, sets, min, max]] of r.items.entries()) {
        const ex = EXERCISE_BY_ID.get(exId)!;
        const compound = ex[4] === 'compound';
        await db.runAsync(
          'INSERT OR IGNORE INTO routine_exercises (id, routine_id, exercise_id, position, sets, rep_min, rep_max, target_rir, rest_seconds) VALUES (?,?,?,?,?,?,?,?,?)',
          `${r.id}-${pi}`, r.id, exId, pi, sets, min, max, compound ? 2 : 1.5, compound ? 150 : 90,
        );
      }
    }

    await db.runAsync("INSERT OR IGNORE INTO week_templates (id, name, active) VALUES ('template-base', 'Semana base', 1)");
    for (const [weekday, sportId, title, routineId, duration, objective, isRest] of TEMPLATE_DAYS) {
      await db.runAsync(
        'INSERT OR IGNORE INTO week_template_days (id, template_id, weekday, sport_id, title, routine_id, time, duration_min, objective, is_rest) VALUES (?,?,?,?,?,?,?,?,?,?)',
        `template-base-${weekday}`, 'template-base', weekday, sportId, title, routineId, isRest ? null : '18:30', duration, objective, isRest ? 1 : 0,
      );
    }

    // Plan the current week and the next three from the template.
    const monday = startOfWeek(todayISO());
    for (let w = 0; w < 4; w++) {
      for (const [weekday, sportId, title, routineId, duration, objective, isRest] of TEMPLATE_DAYS) {
        const date = addDays(monday, w * 7 + weekday - 1);
        await db.runAsync(
          'INSERT OR IGNORE INTO planned_activities (id, date, time, sport_id, title, duration_min, objective, routine_id, is_rest, template_day_id) VALUES (?,?,?,?,?,?,?,?,?,?)',
          `plan-${date}`, date, isRest ? null : '18:30', sportId, title, duration, objective, routineId, isRest ? 1 : 0, `template-base-${weekday}`,
        );
      }
    }

    const goals: [string, string, string | null, number, string][] = [
      ['goal-strength', 'sessions', 'strength', 3, 'Sesiones de fuerza'],
      ['goal-boxing', 'sessions', 'boxing', 1, 'Sesión de boxeo'],
      ['goal-runs', 'sessions', 'run', 2, 'Carreras'],
      ['goal-km', 'distance_km', 'run', 10, 'Kilómetros corriendo'],
      ['goal-mobility', 'sessions', 'recovery', 1, 'Sesión de movilidad'],
    ];
    for (const [id, metric, scope, target, label] of goals) {
      await db.runAsync('INSERT OR IGNORE INTO goals (id, period, metric, scope, target, label, active, created_at) VALUES (?,?,?,?,?,?,1,?)', id, 'week', metric, scope, target, label, now);
    }

    const hiit: [string, string, number, number, number, number, number, number, number][] = [
      ['hiit-tabata', 'Tabata', 180, 20, 10, 8, 1, 0, 120],
      ['hiit-40-20', '40/20 × 10', 300, 40, 20, 10, 1, 0, 180],
      ['hiit-30-30-blocks', '30/30 en 2 bloques', 300, 30, 30, 6, 2, 120, 180],
    ];
    for (const h of hiit) {
      await db.runAsync(
        'INSERT OR IGNORE INTO hiit_protocols (id, name, warmup_seconds, work_seconds, rest_seconds, rounds, blocks, block_rest_seconds, cooldown_seconds) VALUES (?,?,?,?,?,?,?,?,?)',
        ...h,
      );
    }

    await db.runAsync("INSERT OR REPLACE INTO app_settings (key, value) VALUES ('seeded', ?)", JSON.stringify(now));
  });
}
