/**
 * VILTRUM domain model.
 * Every session shares a common envelope (TrainingSession) and keeps its
 * discipline-specific data in a typed, structured payload (SessionData).
 */

export type ID = string;
export type ISODate = string; // YYYY-MM-DD (local)
export type Millis = number; // epoch ms

export type SportCategory = 'strength' | 'combat' | 'run' | 'outdoor' | 'cardio' | 'recovery' | 'custom';

export type SessionStatus = 'in_progress' | 'paused' | 'completed' | 'discarded';

export type SetKind = 'warmup' | 'working' | 'drop';

export interface UserProfile {
  name: string;
  heightCm: number;
  startWeightKg: number | null;
  birthDate: ISODate | null;
  sex: 'male' | 'female' | 'unspecified';
  trainingPreferences: string;
  onboarded: boolean;
  createdAt: Millis;
}

export type ThemePreference = 'dark' | 'light' | 'system';

export interface AppSettings {
  theme: ThemePreference;
  units: 'metric';
  sounds: boolean;
  haptics: boolean;
  defaultRestSeconds: number;
  countdownSeconds: number;
  autoPause: boolean;
  autoPauseSpeedMps: number;
  gpsAccuracyThresholdM: number;
  hidePrivacyZone: boolean;
  privacyZoneRadiusM: number;
  notifications: boolean;
  keepScreenAwake: boolean;
  /** Social › Conectar con la app de Claude: training summary mirrored to the person's Supabase. */
  claudeConnector: boolean;
}

export interface ExerciseCategory {
  id: ID;
  name: string;
}

export interface Exercise {
  id: ID;
  name: string;
  muscleGroup: string; // ExerciseCategory.id
  equipment: string;
  mechanics: 'compound' | 'isolation';
  bodyweight: boolean;
  unilateral: boolean;
  assisted: boolean;
  timed: boolean;
  notes: string;
  custom: boolean;
  archived: boolean;
}

export interface WorkoutRoutine {
  id: ID;
  name: string;
  description: string;
  position: number;
  archived: boolean;
  updatedAt: Millis;
}

export interface RoutineExercise {
  id: ID;
  routineId: ID;
  exerciseId: ID;
  position: number;
  sets: number;
  repMin: number; // or seconds when exercise.timed
  repMax: number;
  targetRir: number;
  restSeconds: number;
  supersetGroup: string | null;
  notes: string;
}

export interface PlannedActivity {
  id: ID;
  date: ISODate;
  time: string | null; // HH:mm
  sportId: string;
  title: string;
  durationMin: number | null;
  description: string;
  objective: string;
  routineId: ID | null;
  notes: string;
  isRest: boolean;
  sessionId: ID | null; // set only when a real session completes it
  templateDayId: ID | null;
}

export interface WeekTemplate {
  id: ID;
  name: string;
  active: boolean;
}

export interface WeekTemplateDay {
  id: ID;
  templateId: ID;
  weekday: number; // 1 = Monday … 7 = Sunday (ISO)
  sportId: string;
  title: string;
  routineId: ID | null;
  time: string | null;
  durationMin: number | null;
  objective: string;
  isRest: boolean;
}

export interface CombatData {
  kind: 'combat';
  sessionType: CombatType;
  rounds: number;
  roundSeconds: number;
  restSeconds: number;
  completedRounds: number;
  technique: string;
}

export type CombatType =
  | 'bag'
  | 'shadow'
  | 'pads'
  | 'technique'
  | 'sparring'
  | 'conditioning'
  | 'circuits'
  | 'footwork';

export interface CardioInterval {
  label: string;
  seconds: number;
  speedKmh?: number | null;
  incline?: number | null;
  resistance?: number | null;
}

export interface CardioData {
  kind: 'cardio';
  machine: string;
  distanceKm: number | null;
  avgSpeedKmh: number | null;
  inclinePct: number | null;
  resistance: number | null;
  avgHr: number | null;
  intervals: CardioInterval[];
  hiitProtocolId: ID | null;
}

export interface RecoveryData {
  kind: 'recovery';
  exercises: string[];
  areas: string[];
  intensity: number; // 1-5
}

export interface CustomData {
  kind: 'custom';
  activityId: ID;
  values: Record<string, number | null>;
}

export interface StrengthData {
  kind: 'strength';
  routineId: ID | null;
  routineName: string;
  currentExerciseIndex: number;
}

export interface GpsData {
  kind: 'gps';
  runType: string | null;
  targetDistanceKm: number | null;
  targetTimeMin: number | null;
}

export type SessionData = StrengthData | CombatData | CardioData | RecoveryData | CustomData | GpsData;

export interface TrainingSession {
  id: ID;
  sportId: string;
  category: SportCategory;
  title: string;
  status: SessionStatus;
  startedAt: Millis;
  endedAt: Millis | null;
  durationSeconds: number; // active time
  notes: string;
  rpe: number | null; // 1-10
  feeling: number | null; // 1-5
  tags: string[];
  plannedId: ID | null;
  calories: number | null;
  data: SessionData;
  createdAt: Millis;
  updatedAt: Millis;
}

export interface SessionExercise {
  id: ID;
  sessionId: ID;
  exerciseId: ID;
  position: number;
  supersetGroup: string | null;
  restSeconds: number;
  repMin: number;
  repMax: number;
  targetRir: number;
  notes: string;
}

export interface TrainingSet {
  id: ID;
  sessionId: ID;
  sessionExerciseId: ID;
  exerciseId: ID;
  setIndex: number;
  kind: SetKind;
  weightKg: number | null;
  reps: number | null;
  durationSeconds: number | null;
  rir: number | null;
  assistKg: number | null;
  completed: boolean;
  completedAt: Millis | null;
}

export interface GPSPoint {
  sessionId: ID;
  ts: Millis;
  lat: number;
  lng: number;
  alt: number | null;
  accuracy: number | null;
  speed: number | null;
  segment: number; // increments after each pause
}

export interface Split {
  sessionId: ID;
  index: number;
  distanceM: number;
  durationSeconds: number;
  paceSecPerKm: number;
  elevationGainM: number;
}

export interface GPSActivity {
  sessionId: ID;
  distanceM: number;
  movingSeconds: number;
  elapsedSeconds: number;
  avgPaceSecPerKm: number | null;
  bestPaceSecPerKm: number | null;
  avgSpeedKmh: number | null;
  maxSpeedKmh: number | null;
  elevationGainM: number;
  elevationLossM: number;
  routeId: ID | null;
  pointCount: number;
}

export interface Route {
  id: ID;
  name: string;
  sportId: string;
  distanceM: number;
  points: [number, number][]; // simplified [lat, lng]
  sourceSessionId: ID | null;
  favorite: boolean;
  createdAt: Millis;
}

export interface BodyMeasurement {
  id: ID;
  date: ISODate;
  weightKg: number | null;
  waistCm: number | null;
  chestCm: number | null;
  armCm: number | null;
  thighCm: number | null;
  hipCm: number | null;
  notes: string;
}

export interface ProgressPhoto {
  id: ID;
  date: ISODate;
  uri: string; // file in the app's private document directory
  pose: 'front' | 'side' | 'back' | 'other';
  notes: string;
}

export type RecordKind = 'max_weight' | 'e1rm' | 'max_reps' | 'max_volume_set' | 'fastest_distance' | 'longest_distance';

export interface PersonalRecord {
  id: ID;
  key: string; // exerciseId or `${sportId}:${distanceKey}`
  kind: RecordKind;
  value: number;
  label: string;
  sessionId: ID;
  achievedAt: Millis;
}

export type GoalMetric = 'sessions' | 'distance_km' | 'duration_min' | 'volume_kg' | 'rounds';
export type GoalPeriod = 'week' | 'month';

export interface Goal {
  id: ID;
  period: GoalPeriod;
  metric: GoalMetric;
  scope: string | null; // sportId or category, null = all
  target: number;
  label: string;
  active: boolean;
  createdAt: Millis;
}

export interface CustomMetric {
  key: string;
  label: string;
  unit: string;
}

export interface CustomActivity {
  id: ID;
  name: string;
  category: SportCategory;
  icon: string;
  metrics: CustomMetric[];
  defaultDurationMin: number | null;
  archived: boolean;
}

export interface HiitProtocol {
  id: ID;
  name: string;
  warmupSeconds: number;
  workSeconds: number;
  restSeconds: number;
  rounds: number;
  blocks: number;
  blockRestSeconds: number;
  cooldownSeconds: number;
}
