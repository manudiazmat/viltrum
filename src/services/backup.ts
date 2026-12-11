import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { getDb, tableColumns } from '../db/client';
import { notifyChange } from '../db/events';
import { BACKUP_TABLES, PRIMARY_KEYS, SCHEMA_VERSION, type BackupTable } from '../db/schema';
import { BACKUP_APP, BACKUP_FORMAT, validateBackup, type BackupFile, type BackupValidation } from '../domain/backup';
import { toISODate } from '../domain/time';
import { photoDir } from './photos';

/**
 * Backups are plain JSON files that never leave the device unless the user
 * shares them. Progress photos are embedded (base64) only when asked.
 */
export async function buildBackup(includePhotos: boolean): Promise<BackupFile & { photoFiles?: Record<string, string> }> {
  const db = await getDb();
  const tables: BackupFile['tables'] = {};
  for (const t of BACKUP_TABLES) {
    tables[t] = await db.getAllAsync<Record<string, unknown>>(`SELECT * FROM ${t}`);
  }
  const out: BackupFile & { photoFiles?: Record<string, string> } = {
    app: BACKUP_APP,
    format: BACKUP_FORMAT,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    tables,
  };
  if (includePhotos && Platform.OS !== 'web') {
    out.photoFiles = {};
    for (const p of tables.progress_photos ?? []) {
      try {
        const f = new File(String(p.uri));
        if (f.exists) out.photoFiles[String(p.id)] = await f.base64();
      } catch {
        // a missing photo file must not block the backup
      }
    }
  }
  return out;
}

export async function exportBackup(includePhotos: boolean): Promise<{ uri: string; bytes: number }> {
  const data = await buildBackup(includePhotos);
  const json = JSON.stringify(data);
  const name = `viltrum-copia-${toISODate(new Date())}.json`;
  if (Platform.OS === 'web') {
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
    return { uri: name, bytes: json.length };
  }
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  await file.write(json);
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Guardar copia de VILTRUM', UTI: 'public.json' });
  }
  return { uri: file.uri, bytes: json.length };
}

export interface ImportPreview {
  validation: BackupValidation;
  photoFiles?: Record<string, string>;
  fileName: string;
}

export async function pickBackup(): Promise<ImportPreview | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'public.json', '*/*'], copyToCacheDirectory: true, multiple: false });
  if (res.canceled || !res.assets?.length) return null;
  const asset = res.assets[0];
  let text: string;
  if (Platform.OS === 'web') {
    text = await (await fetch(asset.uri)).text();
  } else {
    text = await new File(asset.uri).text();
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { fileName: asset.name, validation: { ok: false, errors: ['El archivo no es JSON válido.'], warnings: [], counts: {}, clean: {} } };
  }
  const known: Record<string, Set<string>> = {};
  for (const t of BACKUP_TABLES) known[t] = await tableColumns(t);
  const validation = validateBackup(parsed, known, SCHEMA_VERSION);
  const photoFiles = (parsed as { photoFiles?: Record<string, string> }).photoFiles;
  return { fileName: asset.name, validation, photoFiles: photoFiles && typeof photoFiles === 'object' ? photoFiles : undefined };
}

/**
 * Merges a validated backup: rows are upserted by primary key, so importing
 * the same file twice changes nothing and never creates duplicates.
 * All-or-nothing: any error rolls the whole import back.
 */
export async function applyBackup(preview: ImportPreview): Promise<{ rows: number; photos: number }> {
  if (!preview.validation.ok) throw new Error('La copia no es válida.');
  const db = await getDb();
  let rows = 0;
  let photos = 0;
  const photoUris = new Map<string, string>();

  if (preview.photoFiles && Platform.OS !== 'web') {
    const dir = photoDir();
    for (const [id, b64] of Object.entries(preview.photoFiles)) {
      if (typeof b64 !== 'string' || !/^[A-Za-z0-9+/=]+$/.test(b64.slice(0, 200))) continue;
      const f = new File(dir, `${id}.jpg`);
      if (!f.exists) {
        f.create();
        await f.write(b64, { encoding: 'base64' });
      }
      photoUris.set(id, f.uri);
      photos++;
    }
  }

  await db.withTransactionAsync(async () => {
    for (const table of BACKUP_TABLES) {
      const list = preview.validation.clean[table as BackupTable];
      if (!list?.length) continue;
      const pk = PRIMARY_KEYS[table];
      for (const raw of list) {
        const row = { ...raw };
        if (table === 'progress_photos' && photoUris.has(String(row.id))) row.uri = photoUris.get(String(row.id));
        if (table === 'app_settings' && row.key === 'seeded') continue;
        const cols = Object.keys(row);
        const updates = cols.filter((c) => !pk.includes(c)).map((c) => `${c}=excluded.${c}`);
        const sql = `INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})
          ON CONFLICT(${pk.join(',')}) DO ${updates.length ? `UPDATE SET ${updates.join(',')}` : 'NOTHING'}`;
        await db.runAsync(sql, ...cols.map((c) => row[c] as string | number | null));
        rows++;
      }
    }
  });
  notifyChange('all');
  return { rows, photos };
}

/** Deletes every user record and re-seeds the defaults. */
export async function wipeAllData() {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (const t of [...BACKUP_TABLES].reverse()) await db.execAsync(`DELETE FROM ${t};`);
    await db.execAsync('DELETE FROM active_state;');
    await db.execAsync('DELETE FROM coach_messages;');
    await db.execAsync('DELETE FROM coach_proposals;');
  });
  if (Platform.OS !== 'web') {
    try {
      const dir = photoDir();
      if (dir.exists) dir.delete();
    } catch {
      // nothing to delete
    }
  }
  const { seedDatabase } = await import('../db/seed');
  await seedDatabase(db);
  notifyChange('all');
}
