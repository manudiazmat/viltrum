/**
 * SQLite schema, versioned with PRAGMA user_version.
 * Add a new entry to MIGRATIONS for every change; never edit a shipped one.
 */
export const MIGRATIONS: string[] = [
  // v1 — initial schema
  `
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS user_profile (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    name TEXT NOT NULL DEFAULT '',
    height_cm REAL NOT NULL DEFAULT 175,
    start_weight_kg REAL,
    birth_date TEXT,
    sex TEXT NOT NULL DEFAULT 'unspecified',
    training_preferences TEXT NOT NULL DEFAULT '',
    onboarded INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS active_state (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS exercise_categories (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    position INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS exercises (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    muscle_group TEXT NOT NULL REFERENCES exercise_categories(id),
    equipment TEXT NOT NULL DEFAULT '',
    mechanics TEXT NOT NULL DEFAULT 'isolation',
    bodyweight INTEGER NOT NULL DEFAULT 0,
    unilateral INTEGER NOT NULL DEFAULT 0,
    assisted INTEGER NOT NULL DEFAULT 0,
    timed INTEGER NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    custom INTEGER NOT NULL DEFAULT 0,
    archived INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS idx_exercises_group ON exercises(muscle_group);

  CREATE TABLE IF NOT EXISTS workout_routines (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    position INTEGER NOT NULL DEFAULT 0,
    archived INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS routine_exercises (
    id TEXT PRIMARY KEY NOT NULL,
    routine_id TEXT NOT NULL REFERENCES workout_routines(id) ON DELETE CASCADE,
    exercise_id TEXT NOT NULL REFERENCES exercises(id),
    position INTEGER NOT NULL,
    sets INTEGER NOT NULL,
    rep_min INTEGER NOT NULL,
    rep_max INTEGER NOT NULL,
    target_rir REAL NOT NULL DEFAULT 2,
    rest_seconds INTEGER NOT NULL DEFAULT 120,
    superset_group TEXT,
    notes TEXT NOT NULL DEFAULT ''
  );
  CREATE INDEX IF NOT EXISTS idx_routine_ex ON routine_exercises(routine_id, position);

  CREATE TABLE IF NOT EXISTS week_templates (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS week_template_days (
    id TEXT PRIMARY KEY NOT NULL,
    template_id TEXT NOT NULL REFERENCES week_templates(id) ON DELETE CASCADE,
    weekday INTEGER NOT NULL CHECK (weekday BETWEEN 1 AND 7),
    sport_id TEXT NOT NULL,
    title TEXT NOT NULL,
    routine_id TEXT,
    time TEXT,
    duration_min INTEGER,
    objective TEXT NOT NULL DEFAULT '',
    is_rest INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS planned_activities (
    id TEXT PRIMARY KEY NOT NULL,
    date TEXT NOT NULL,
    time TEXT,
    sport_id TEXT NOT NULL,
    title TEXT NOT NULL,
    duration_min INTEGER,
    description TEXT NOT NULL DEFAULT '',
    objective TEXT NOT NULL DEFAULT '',
    routine_id TEXT,
    notes TEXT NOT NULL DEFAULT '',
    is_rest INTEGER NOT NULL DEFAULT 0,
    session_id TEXT,
    template_day_id TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_planned_date ON planned_activities(date);

  CREATE TABLE IF NOT EXISTS training_sessions (
    id TEXT PRIMARY KEY NOT NULL,
    sport_id TEXT NOT NULL,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    status TEXT NOT NULL,
    started_at INTEGER NOT NULL,
    ended_at INTEGER,
    duration_seconds INTEGER NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    rpe INTEGER,
    feeling INTEGER,
    tags TEXT NOT NULL DEFAULT '[]',
    planned_id TEXT,
    calories INTEGER,
    data TEXT NOT NULL DEFAULT '{}',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_sessions_start ON training_sessions(started_at);
  CREATE INDEX IF NOT EXISTS idx_sessions_sport ON training_sessions(sport_id);

  CREATE TABLE IF NOT EXISTS session_exercises (
    id TEXT PRIMARY KEY NOT NULL,
    session_id TEXT NOT NULL REFERENCES training_sessions(id) ON DELETE CASCADE,
    exercise_id TEXT NOT NULL,
    position INTEGER NOT NULL,
    superset_group TEXT,
    rest_seconds INTEGER NOT NULL DEFAULT 120,
    rep_min INTEGER NOT NULL DEFAULT 8,
    rep_max INTEGER NOT NULL DEFAULT 12,
    target_rir REAL NOT NULL DEFAULT 2,
    notes TEXT NOT NULL DEFAULT ''
  );
  CREATE INDEX IF NOT EXISTS idx_session_ex ON session_exercises(session_id, position);

  CREATE TABLE IF NOT EXISTS training_sets (
    id TEXT PRIMARY KEY NOT NULL,
    session_id TEXT NOT NULL REFERENCES training_sessions(id) ON DELETE CASCADE,
    session_exercise_id TEXT NOT NULL REFERENCES session_exercises(id) ON DELETE CASCADE,
    exercise_id TEXT NOT NULL,
    set_index INTEGER NOT NULL,
    kind TEXT NOT NULL DEFAULT 'working',
    weight_kg REAL,
    reps INTEGER,
    duration_seconds INTEGER,
    rir REAL,
    assist_kg REAL,
    completed INTEGER NOT NULL DEFAULT 0,
    completed_at INTEGER
  );
  CREATE INDEX IF NOT EXISTS idx_sets_session ON training_sets(session_id);
  CREATE INDEX IF NOT EXISTS idx_sets_exercise ON training_sets(exercise_id, completed_at);

  CREATE TABLE IF NOT EXISTS gps_activities (
    session_id TEXT PRIMARY KEY NOT NULL REFERENCES training_sessions(id) ON DELETE CASCADE,
    distance_m REAL NOT NULL DEFAULT 0,
    moving_seconds REAL NOT NULL DEFAULT 0,
    elapsed_seconds REAL NOT NULL DEFAULT 0,
    avg_pace REAL,
    best_pace REAL,
    avg_speed_kmh REAL,
    max_speed_kmh REAL,
    elevation_gain_m REAL NOT NULL DEFAULT 0,
    elevation_loss_m REAL NOT NULL DEFAULT 0,
    route_id TEXT,
    point_count INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS gps_points (
    session_id TEXT NOT NULL REFERENCES training_sessions(id) ON DELETE CASCADE,
    ts INTEGER NOT NULL,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    alt REAL,
    accuracy REAL,
    speed REAL,
    segment INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (session_id, ts)
  );

  CREATE TABLE IF NOT EXISTS splits (
    session_id TEXT NOT NULL REFERENCES training_sessions(id) ON DELETE CASCADE,
    idx INTEGER NOT NULL,
    distance_m REAL NOT NULL,
    duration_seconds REAL NOT NULL,
    pace REAL NOT NULL,
    elevation_gain_m REAL NOT NULL DEFAULT 0,
    PRIMARY KEY (session_id, idx)
  );

  CREATE TABLE IF NOT EXISTS routes (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    sport_id TEXT NOT NULL,
    distance_m REAL NOT NULL,
    points TEXT NOT NULL,
    source_session_id TEXT,
    favorite INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS body_measurements (
    id TEXT PRIMARY KEY NOT NULL,
    date TEXT NOT NULL,
    weight_kg REAL,
    waist_cm REAL,
    chest_cm REAL,
    arm_cm REAL,
    thigh_cm REAL,
    hip_cm REAL,
    notes TEXT NOT NULL DEFAULT ''
  );
  CREATE INDEX IF NOT EXISTS idx_body_date ON body_measurements(date);

  CREATE TABLE IF NOT EXISTS progress_photos (
    id TEXT PRIMARY KEY NOT NULL,
    date TEXT NOT NULL,
    uri TEXT NOT NULL,
    pose TEXT NOT NULL DEFAULT 'front',
    notes TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS personal_records (
    id TEXT PRIMARY KEY NOT NULL,
    key TEXT NOT NULL,
    kind TEXT NOT NULL,
    value REAL NOT NULL,
    label TEXT NOT NULL,
    session_id TEXT NOT NULL,
    achieved_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_pr_key ON personal_records(key, kind);

  CREATE TABLE IF NOT EXISTS goals (
    id TEXT PRIMARY KEY NOT NULL,
    period TEXT NOT NULL,
    metric TEXT NOT NULL,
    scope TEXT,
    target REAL NOT NULL,
    label TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS custom_activities (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'custom',
    icon TEXT NOT NULL DEFAULT 'star',
    metrics TEXT NOT NULL DEFAULT '[]',
    default_duration_min INTEGER,
    archived INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS hiit_protocols (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    warmup_seconds INTEGER NOT NULL DEFAULT 0,
    work_seconds INTEGER NOT NULL,
    rest_seconds INTEGER NOT NULL,
    rounds INTEGER NOT NULL,
    blocks INTEGER NOT NULL DEFAULT 1,
    block_rest_seconds INTEGER NOT NULL DEFAULT 0,
    cooldown_seconds INTEGER NOT NULL DEFAULT 0
  );
  `,
  // v2 — the first log of an exercise is a baseline, not a "new record"
  `
  ALTER TABLE personal_records ADD COLUMN is_baseline INTEGER NOT NULL DEFAULT 0;
  `,
  // v3 — conversation with the AI coach, kept only on this device
  `
  CREATE TABLE IF NOT EXISTS coach_messages (
    id TEXT PRIMARY KEY NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
    content TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  `,
  // v4 — the coach can propose changes (Anthropic content blocks + one row per proposal)
  `
  ALTER TABLE coach_messages ADD COLUMN blocks TEXT;
  CREATE TABLE IF NOT EXISTS coach_proposals (
    tool_use_id TEXT PRIMARY KEY NOT NULL,
    message_id TEXT NOT NULL,
    name TEXT NOT NULL,
    input TEXT NOT NULL,
    summary TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    result TEXT,
    updated_at INTEGER NOT NULL
  );
  `,
];

export const SCHEMA_VERSION = MIGRATIONS.length;

/** Tables included in a backup, in dependency order (parents first). */
export const BACKUP_TABLES = [
  'user_profile',
  'app_settings',
  'exercise_categories',
  'exercises',
  'workout_routines',
  'routine_exercises',
  'week_templates',
  'week_template_days',
  'planned_activities',
  'training_sessions',
  'session_exercises',
  'training_sets',
  'gps_activities',
  'gps_points',
  'splits',
  'routes',
  'body_measurements',
  'progress_photos',
  'personal_records',
  'goals',
  'custom_activities',
  'hiit_protocols',
] as const;

export type BackupTable = (typeof BACKUP_TABLES)[number];

/** Primary key columns per table, used to de-duplicate on import. */
export const PRIMARY_KEYS: Record<BackupTable, string[]> = {
  user_profile: ['id'],
  app_settings: ['key'],
  exercise_categories: ['id'],
  exercises: ['id'],
  workout_routines: ['id'],
  routine_exercises: ['id'],
  week_templates: ['id'],
  week_template_days: ['id'],
  planned_activities: ['id'],
  training_sessions: ['id'],
  session_exercises: ['id'],
  training_sets: ['id'],
  gps_activities: ['session_id'],
  gps_points: ['session_id', 'ts'],
  splits: ['session_id', 'idx'],
  routes: ['id'],
  body_measurements: ['id'],
  progress_photos: ['id'],
  personal_records: ['id'],
  goals: ['id'],
  custom_activities: ['id'],
  hiit_protocols: ['id'],
};

/** Columns that must be present and non-null in each imported row. */
export const REQUIRED_COLUMNS: Record<BackupTable, string[]> = {
  user_profile: ['id', 'created_at'],
  app_settings: ['key', 'value'],
  exercise_categories: ['id', 'name'],
  exercises: ['id', 'name', 'muscle_group'],
  workout_routines: ['id', 'name', 'updated_at'],
  routine_exercises: ['id', 'routine_id', 'exercise_id', 'position', 'sets', 'rep_min', 'rep_max'],
  week_templates: ['id', 'name'],
  week_template_days: ['id', 'template_id', 'weekday', 'sport_id', 'title'],
  planned_activities: ['id', 'date', 'sport_id', 'title'],
  training_sessions: ['id', 'sport_id', 'category', 'title', 'status', 'started_at', 'created_at', 'updated_at'],
  session_exercises: ['id', 'session_id', 'exercise_id', 'position'],
  training_sets: ['id', 'session_id', 'session_exercise_id', 'exercise_id', 'set_index'],
  gps_activities: ['session_id'],
  gps_points: ['session_id', 'ts', 'lat', 'lng'],
  splits: ['session_id', 'idx', 'distance_m', 'duration_seconds', 'pace'],
  routes: ['id', 'name', 'sport_id', 'distance_m', 'points', 'created_at'],
  body_measurements: ['id', 'date'],
  progress_photos: ['id', 'date', 'uri'],
  personal_records: ['id', 'key', 'kind', 'value', 'label', 'session_id', 'achieved_at'],
  goals: ['id', 'period', 'metric', 'target', 'label', 'created_at'],
  custom_activities: ['id', 'name'],
  hiit_protocols: ['id', 'name', 'work_seconds', 'rest_seconds', 'rounds'],
};
