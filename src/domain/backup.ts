import { BACKUP_TABLES, PRIMARY_KEYS, REQUIRED_COLUMNS, type BackupTable } from '../db/schema';

export const BACKUP_FORMAT = 1;
export const BACKUP_APP = 'VILTRUM';

export interface BackupFile {
  app: typeof BACKUP_APP;
  format: number;
  schemaVersion: number;
  exportedAt: string;
  tables: Partial<Record<BackupTable, Record<string, unknown>[]>>;
}

export interface BackupValidation {
  ok: boolean;
  errors: string[];
  warnings: string[];
  counts: Partial<Record<BackupTable, number>>;
  /** rows with unknown columns removed, ready to upsert */
  clean: Partial<Record<BackupTable, Record<string, unknown>[]>>;
}

const MAX_ERRORS = 12;

/**
 * Validates an imported backup before anything touches the database.
 * - checks the envelope (app, format, schema version)
 * - only known tables, only known columns (column names are never taken from the file blindly)
 * - required columns present, scalar values only
 * - duplicate primary keys inside the file are collapsed (last one wins) and reported
 */
export function validateBackup(input: unknown, knownColumns: Record<string, Set<string>>, currentSchema: number): BackupValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const counts: BackupValidation['counts'] = {};
  const clean: BackupValidation['clean'] = {};
  const fail = (msg: string) => {
    if (errors.length < MAX_ERRORS) errors.push(msg);
  };

  if (!input || typeof input !== 'object') {
    return { ok: false, errors: ['El archivo no contiene un objeto JSON.'], warnings, counts, clean };
  }
  const file = input as Partial<BackupFile>;
  if (file.app !== BACKUP_APP) fail('No es una copia de seguridad de VILTRUM.');
  if (file.format !== BACKUP_FORMAT) fail(`Formato de copia no compatible (${String(file.format)}).`);
  if (typeof file.schemaVersion !== 'number') fail('Falta la versión del esquema.');
  else if (file.schemaVersion > currentSchema) fail('La copia se creó con una versión más nueva de VILTRUM. Actualiza la app antes de importarla.');
  if (!file.tables || typeof file.tables !== 'object') {
    fail('La copia no contiene tablas.');
    return { ok: false, errors, warnings, counts, clean };
  }

  for (const name of Object.keys(file.tables)) {
    if (!(BACKUP_TABLES as readonly string[]).includes(name)) warnings.push(`Tabla desconocida ignorada: ${name}.`);
  }

  for (const table of BACKUP_TABLES) {
    const rows = (file.tables as Record<string, unknown>)[table];
    if (rows === undefined) continue;
    if (!Array.isArray(rows)) {
      fail(`La tabla ${table} no es una lista.`);
      continue;
    }
    const cols = knownColumns[table];
    if (!cols) {
      fail(`La tabla ${table} no existe en esta versión.`);
      continue;
    }
    const pk = PRIMARY_KEYS[table];
    const required = REQUIRED_COLUMNS[table];
    const seen = new Map<string, Record<string, unknown>>();
    let dropped = 0;
    rows.forEach((row, i) => {
      if (!row || typeof row !== 'object' || Array.isArray(row)) {
        fail(`${table}[${i}] no es un registro válido.`);
        return;
      }
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(row as Record<string, unknown>)) {
        if (!cols.has(k)) {
          dropped++;
          continue;
        }
        if (v !== null && typeof v === 'object') {
          fail(`${table}[${i}].${k} tiene un valor no admitido.`);
          return;
        }
        out[k] = v;
      }
      for (const r of required) {
        if (out[r] === undefined || out[r] === null || out[r] === '') {
          fail(`${table}[${i}] no tiene ${r}.`);
          return;
        }
      }
      const key = pk.map((c) => String(out[c])).join('|');
      if (seen.has(key)) warnings.push(`Registro duplicado en ${table} (${key}); se conserva el último.`);
      seen.set(key, out);
    });
    if (dropped > 0) warnings.push(`${table}: ${dropped} campos desconocidos ignorados.`);
    clean[table] = [...seen.values()];
    counts[table] = seen.size;
  }

  return { ok: errors.length === 0, errors, warnings: warnings.slice(0, MAX_ERRORS), counts, clean };
}
