import type { SportCategory } from './types';

/**
 * SportType catalogue. Built-in sports live in code (stable ids, safe to
 * reference from backups); user-defined ones live in the custom_activities
 * table and are addressed as `custom:<id>`.
 * Adding a new combat sport = one entry here with category 'combat'.
 */
export interface SportType {
  id: string;
  name: string;
  category: SportCategory;
  icon: IconName;
  gps: boolean;
  /** pace (min/km) for foot sports, speed (km/h) for wheels */
  speedMetric: 'pace' | 'speed' | null;
  /** MET used for calorie estimates when nothing better exists */
  met: number;
  /** plausible top speed in m/s, used to reject GPS spikes */
  maxSpeedMps: number;
}

export type IconName =
  | 'dumbbell'
  | 'boxing'
  | 'run'
  | 'walk'
  | 'mountain'
  | 'bike'
  | 'route'
  | 'compass'
  | 'treadmill'
  | 'rower'
  | 'stairs'
  | 'zap'
  | 'heart'
  | 'stretch'
  | 'yoga'
  | 'wind'
  | 'leaf'
  | 'moon'
  | 'star'
  | 'target'
  | 'activity';

export const CATEGORY_LABEL: Record<SportCategory, string> = {
  strength: 'Fuerza',
  combat: 'Combate',
  run: 'Correr',
  outdoor: 'Outdoor',
  cardio: 'Cardio',
  recovery: 'Recuperación',
  custom: 'Personalizada',
};

export const CATEGORY_CODE: Record<SportCategory, string> = {
  strength: 'STRENGTH',
  combat: 'COMBAT',
  run: 'RUN',
  outdoor: 'OUTDOOR',
  cardio: 'CARDIO',
  recovery: 'RECOVERY',
  custom: 'CUSTOM',
};

export const CATEGORY_ORDER: SportCategory[] = ['strength', 'combat', 'run', 'outdoor', 'cardio', 'recovery', 'custom'];

export const SPORTS: SportType[] = [
  { id: 'strength', name: 'Musculación', category: 'strength', icon: 'dumbbell', gps: false, speedMetric: null, met: 5, maxSpeedMps: 0 },

  { id: 'boxing', name: 'Boxeo', category: 'combat', icon: 'boxing', gps: false, speedMetric: null, met: 7.8, maxSpeedMps: 0 },

  { id: 'run', name: 'Carrera', category: 'run', icon: 'run', gps: true, speedMetric: 'pace', met: 9.8, maxSpeedMps: 11 },

  { id: 'walk', name: 'Caminar', category: 'outdoor', icon: 'walk', gps: true, speedMetric: 'pace', met: 3.5, maxSpeedMps: 4 },
  { id: 'hike', name: 'Senderismo', category: 'outdoor', icon: 'mountain', gps: true, speedMetric: 'pace', met: 6, maxSpeedMps: 5 },
  { id: 'cycling', name: 'Ciclismo', category: 'outdoor', icon: 'bike', gps: true, speedMetric: 'speed', met: 7.5, maxSpeedMps: 25 },
  { id: 'outdoor-route', name: 'Ruta outdoor', category: 'outdoor', icon: 'route', gps: true, speedMetric: 'pace', met: 5, maxSpeedMps: 6 },
  { id: 'excursion', name: 'Excursión', category: 'outdoor', icon: 'compass', gps: true, speedMetric: 'pace', met: 4.5, maxSpeedMps: 5 },

  { id: 'treadmill', name: 'Cinta de correr', category: 'cardio', icon: 'treadmill', gps: false, speedMetric: 'pace', met: 8, maxSpeedMps: 0 },
  { id: 'stationary-bike', name: 'Bicicleta estática', category: 'cardio', icon: 'bike', gps: false, speedMetric: 'speed', met: 7, maxSpeedMps: 0 },
  { id: 'elliptical', name: 'Elíptica', category: 'cardio', icon: 'activity', gps: false, speedMetric: 'speed', met: 5, maxSpeedMps: 0 },
  { id: 'rower', name: 'Remo ergómetro', category: 'cardio', icon: 'rower', gps: false, speedMetric: 'pace', met: 7, maxSpeedMps: 0 },
  { id: 'stair', name: 'Escaladora', category: 'cardio', icon: 'stairs', gps: false, speedMetric: null, met: 9, maxSpeedMps: 0 },
  { id: 'hiit', name: 'HIIT', category: 'cardio', icon: 'zap', gps: false, speedMetric: null, met: 8, maxSpeedMps: 0 },
  { id: 'cardio-free', name: 'Cardio libre', category: 'cardio', icon: 'heart', gps: false, speedMetric: null, met: 6, maxSpeedMps: 0 },

  { id: 'mobility', name: 'Movilidad', category: 'recovery', icon: 'stretch', gps: false, speedMetric: null, met: 2.5, maxSpeedMps: 0 },
  { id: 'stretching', name: 'Estiramientos', category: 'recovery', icon: 'stretch', gps: false, speedMetric: null, met: 2.3, maxSpeedMps: 0 },
  { id: 'yoga', name: 'Yoga', category: 'recovery', icon: 'yoga', gps: false, speedMetric: null, met: 3, maxSpeedMps: 0 },
  { id: 'active-recovery', name: 'Recuperación activa', category: 'recovery', icon: 'leaf', gps: false, speedMetric: null, met: 3, maxSpeedMps: 0 },
  { id: 'breathing', name: 'Respiración', category: 'recovery', icon: 'wind', gps: false, speedMetric: null, met: 1.3, maxSpeedMps: 0 },
  { id: 'flexibility', name: 'Flexibilidad', category: 'recovery', icon: 'stretch', gps: false, speedMetric: null, met: 2.5, maxSpeedMps: 0 },
];

export const REST_SPORT_ID = 'rest';

const byId = new Map(SPORTS.map((s) => [s.id, s]));

export function getSport(id: string): SportType {
  if (id === REST_SPORT_ID) {
    return { id, name: 'Descanso', category: 'recovery', icon: 'moon', gps: false, speedMetric: null, met: 1, maxSpeedMps: 0 };
  }
  const found = byId.get(id);
  if (found) return found;
  if (id.startsWith('custom:')) {
    return { id, name: 'Actividad personalizada', category: 'custom', icon: 'star', gps: false, speedMetric: null, met: 5, maxSpeedMps: 0 };
  }
  return { id, name: id, category: 'custom', icon: 'activity', gps: false, speedMetric: null, met: 5, maxSpeedMps: 0 };
}

export function sportsByCategory(category: SportCategory): SportType[] {
  return SPORTS.filter((s) => s.category === category);
}

export const COMBAT_TYPES: { id: import('./types').CombatType; label: string; met: number }[] = [
  { id: 'bag', label: 'Saco', met: 7.8 },
  { id: 'shadow', label: 'Sombra', met: 6 },
  { id: 'pads', label: 'Manoplas', met: 8 },
  { id: 'technique', label: 'Técnica', met: 5 },
  { id: 'sparring', label: 'Sparring', met: 9.5 },
  { id: 'conditioning', label: 'Acondicionamiento', met: 8 },
  { id: 'circuits', label: 'Circuitos', met: 8 },
  { id: 'footwork', label: 'Desplazamientos', met: 6 },
];
