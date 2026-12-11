// VILTRUM · catálogo de acciones que la IA puede pedir (entrenador de la app y conector de Claude).
// Un único sitio: lo usan la app (que las ejecuta en el dispositivo), la función «coach»
// (se las ofrece a Claude como herramientas) y la función «mcp» (conector de la app de Claude).
// Sin imports: tiene que funcionar igual en React Native y en Deno.

export interface ActionDef {
  name: string;
  /** Lo que lee el modelo para decidir cuándo usarla. */
  description: string;
  input_schema: { type: 'object'; properties: Record<string, unknown>; required?: string[]; additionalProperties?: boolean };
}

const date = { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'Fecha AAAA-MM-DD' };
const time = { type: ['string', 'null'], pattern: '^([01]\\d|2[0-3]):[0-5]\\d$', description: 'Hora HH:MM (24 h) o null para sin hora' };
const sportId = {
  type: 'string',
  description:
    'Disciplina. Una de: strength (musculación), boxing, run, walk, hike, cycling, outdoor-route, excursion, treadmill, stationary-bike, elliptical, rower, stair, hiit, cardio-free, mobility, stretching, yoga, active-recovery, breathing, flexibility, o custom:<id> para actividades personalizadas.',
};
const id = (what: string) => ({ type: 'string', description: `Id de ${what} (tal como aparece en los datos)` });
const minutes = { type: 'number', exclusiveMinimum: 0, maximum: 1440 };

export const MUSCLE_GROUPS = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves', 'core', 'forearms', 'fullbody'] as const;
export const GOAL_METRICS = ['sessions', 'distance_km', 'duration_min', 'volume_kg', 'rounds'] as const;

export const ACTIONS: ActionDef[] = [
  // ── Plan ──
  {
    name: 'plan_add',
    description: 'Añade una actividad al plan en una fecha (o un día de descanso con rest=true). Para fuerza, puedes enlazar una rutina con routine_id.',
    input_schema: {
      type: 'object',
      properties: { date, sport_id: sportId, title: { type: 'string', maxLength: 80 }, time, duration_min: minutes, objective: { type: 'string', maxLength: 200 }, notes: { type: 'string', maxLength: 500 }, routine_id: id('la rutina'), rest: { type: 'boolean' } },
      required: ['date', 'title'],
      additionalProperties: false,
    },
  },
  {
    name: 'plan_update',
    description: 'Cambia una actividad planificada: moverla de día u hora, cambiar disciplina, título, duración, objetivo, notas o rutina. Solo se cambian los campos que pases.',
    input_schema: {
      type: 'object',
      properties: { id: id('la actividad planificada'), date, time, sport_id: sportId, title: { type: 'string', maxLength: 80 }, duration_min: minutes, objective: { type: 'string', maxLength: 200 }, notes: { type: 'string', maxLength: 500 }, routine_id: { type: ['string', 'null'] } },
      required: ['id'],
      additionalProperties: false,
    },
  },
  { name: 'plan_delete', description: 'Quita una actividad del plan.', input_schema: { type: 'object', properties: { id: id('la actividad planificada') }, required: ['id'], additionalProperties: false } },
  { name: 'plan_mark_rest', description: 'Convierte una actividad planificada (no hecha) en día de descanso.', input_schema: { type: 'object', properties: { id: id('la actividad planificada') }, required: ['id'], additionalProperties: false } },

  // ── Plantilla semanal ──
  {
    name: 'template_set_day',
    description: 'Crea o cambia una entrada de la plantilla semanal (lo que se repite cada semana). weekday: 1 = lunes … 7 = domingo. Pasa id para editar una existente.',
    input_schema: {
      type: 'object',
      properties: { id: id('la entrada de plantilla'), weekday: { type: 'integer', minimum: 1, maximum: 7 }, sport_id: sportId, title: { type: 'string', maxLength: 80 }, time, duration_min: minutes, objective: { type: 'string', maxLength: 200 }, routine_id: { type: ['string', 'null'] }, rest: { type: 'boolean' } },
      required: ['weekday', 'title'],
      additionalProperties: false,
    },
  },
  { name: 'template_delete_day', description: 'Quita una entrada de la plantilla semanal.', input_schema: { type: 'object', properties: { id: id('la entrada de plantilla') }, required: ['id'], additionalProperties: false } },
  { name: 'template_apply_week', description: 'Rellena con la plantilla la semana que contiene esa fecha (solo los días que estén vacíos).', input_schema: { type: 'object', properties: { date }, required: ['date'], additionalProperties: false } },

  // ── Sesiones hechas ──
  {
    name: 'session_log',
    description: 'Registra un entrenamiento ya hecho (sin series detalladas): disciplina, fecha, minutos y, si aplica, distancia, rounds, esfuerzo (1-10) y notas. No uses fechas futuras.',
    input_schema: {
      type: 'object',
      properties: { date, sport_id: sportId, minutes, title: { type: 'string', maxLength: 80 }, time, distance_km: { type: 'number', minimum: 0, maximum: 500 }, rounds: { type: 'integer', minimum: 0, maximum: 100 }, rpe: { type: 'integer', minimum: 1, maximum: 10 }, notes: { type: 'string', maxLength: 500 }, planned_id: id('la actividad planificada que completa') },
      required: ['date', 'sport_id', 'minutes'],
      additionalProperties: false,
    },
  },
  {
    name: 'session_update',
    description: 'Corrige un entrenamiento hecho: título, notas, esfuerzo (1-10) o duración en minutos.',
    input_schema: {
      type: 'object',
      properties: { id: id('la sesión'), title: { type: 'string', maxLength: 80 }, notes: { type: 'string', maxLength: 1000 }, rpe: { type: ['integer', 'null'], minimum: 1, maximum: 10 }, duration_min: minutes },
      required: ['id'],
      additionalProperties: false,
    },
  },
  { name: 'session_delete', description: 'Borra un entrenamiento hecho (con sus series, ruta y récords). No se puede deshacer.', input_schema: { type: 'object', properties: { id: id('la sesión') }, required: ['id'], additionalProperties: false } },

  // ── Rutinas y ejercicios ──
  {
    name: 'routine_save',
    description:
      'Crea una rutina de fuerza o, con id, reescribe una existente (la lista de ejercicios sustituye a la anterior, en ese orden). Cada ejercicio se indica por su nombre exacto de la biblioteca o por su id; reps en rango (rep_min-rep_max) y descanso en segundos.',
    input_schema: {
      type: 'object',
      properties: {
        id: id('la rutina a reescribir'),
        name: { type: 'string', maxLength: 60 },
        description: { type: 'string', maxLength: 300 },
        exercises: {
          type: 'array',
          minItems: 1,
          maxItems: 20,
          items: {
            type: 'object',
            properties: { exercise: { type: 'string', description: 'Nombre o id del ejercicio' }, sets: { type: 'integer', minimum: 1, maximum: 10 }, rep_min: { type: 'integer', minimum: 1, maximum: 300 }, rep_max: { type: 'integer', minimum: 1, maximum: 300 }, rest_seconds: { type: 'integer', minimum: 0, maximum: 900 }, target_rir: { type: 'integer', minimum: 0, maximum: 5 }, notes: { type: 'string', maxLength: 200 } },
            required: ['exercise', 'sets', 'rep_min', 'rep_max'],
            additionalProperties: false,
          },
        },
      },
      required: ['name', 'exercises'],
      additionalProperties: false,
    },
  },
  { name: 'routine_delete', description: 'Archiva una rutina (deja de aparecer; las sesiones pasadas no se tocan).', input_schema: { type: 'object', properties: { id: id('la rutina') }, required: ['id'], additionalProperties: false } },
  {
    name: 'exercise_create',
    description: 'Añade un ejercicio nuevo a la biblioteca.',
    input_schema: {
      type: 'object',
      properties: { name: { type: 'string', maxLength: 60 }, muscle_group: { type: 'string', enum: [...MUSCLE_GROUPS] }, equipment: { type: 'string', maxLength: 40 }, mechanics: { type: 'string', enum: ['compound', 'isolation'] }, bodyweight: { type: 'boolean' }, timed: { type: 'boolean', description: 'Se mide en segundos en vez de repeticiones' } },
      required: ['name', 'muscle_group'],
      additionalProperties: false,
    },
  },

  // ── Objetivos, perfil y cuerpo ──
  {
    name: 'goal_save',
    description: 'Crea un objetivo semanal o mensual o, con id, lo cambia. metric: sessions (nº de sesiones), distance_km, duration_min, volume_kg (fuerza) o rounds (boxeo). scope: id de disciplina o categoría (strength, combat, run, outdoor, cardio, recovery) o null para todo.',
    input_schema: {
      type: 'object',
      properties: { id: id('el objetivo'), period: { type: 'string', enum: ['week', 'month'] }, metric: { type: 'string', enum: [...GOAL_METRICS] }, target: { type: 'number', exclusiveMinimum: 0 }, label: { type: 'string', maxLength: 60 }, scope: { type: ['string', 'null'] }, active: { type: 'boolean' } },
      required: ['period', 'metric', 'target'],
      additionalProperties: false,
    },
  },
  { name: 'goal_delete', description: 'Borra un objetivo.', input_schema: { type: 'object', properties: { id: id('el objetivo') }, required: ['id'], additionalProperties: false } },
  {
    name: 'profile_update',
    description: 'Cambia datos del perfil: nombre, altura (cm), fecha de nacimiento o preferencias y notas de entrenamiento (lesiones, horarios…).',
    input_schema: {
      type: 'object',
      properties: { name: { type: 'string', maxLength: 40 }, height_cm: { type: 'number', minimum: 120, maximum: 230 }, birth_date: { type: ['string', 'null'], pattern: '^\\d{4}-\\d{2}-\\d{2}$' }, training_preferences: { type: 'string', maxLength: 1000 } },
      additionalProperties: false,
    },
  },
  {
    name: 'body_weight_log',
    description: 'Apunta el peso corporal de un día.',
    input_schema: { type: 'object', properties: { date, weight_kg: { type: 'number', minimum: 30, maximum: 300 } }, required: ['date', 'weight_kg'], additionalProperties: false },
  },
];

export const ACTION_NAMES = new Set(ACTIONS.map((a) => a.name));
