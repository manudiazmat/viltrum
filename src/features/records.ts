import { fmtDuration, fmtKg, fmtKm, fmtNumber } from '../domain/format';
import type { PersonalRecord } from '../domain/types';

export function formatRecord(r: PersonalRecord): string {
  switch (r.kind) {
    case 'max_weight':
    case 'e1rm':
      return `${fmtKg(r.value)} kg`;
    case 'max_reps':
      return `${fmtNumber(r.value)} reps`;
    case 'max_volume_set':
      return `${fmtNumber(r.value)} kg`;
    case 'fastest_distance':
      return fmtDuration(r.value);
    case 'longest_distance':
      return `${fmtKm(r.value)} km`;
  }
}
