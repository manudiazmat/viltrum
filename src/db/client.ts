import * as SQLite from 'expo-sqlite';
import { MIGRATIONS, SCHEMA_VERSION } from './schema';
import { seedDatabase } from './seed';

/**
 * One shared connection for the whole app, including the background GPS task
 * (which runs in the same JS runtime but outside React).
 */
let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync('viltrum.db');
      await migrate(db);
      await seedDatabase(db);
      return db;
    })().catch((e) => {
      dbPromise = null;
      throw e;
    });
  }
  return dbPromise;
}

async function migrate(db: SQLite.SQLiteDatabase) {
  await db.execAsync('PRAGMA foreign_keys = ON;');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let current = row?.user_version ?? 0;
  while (current < SCHEMA_VERSION) {
    const sql = MIGRATIONS[current];
    await db.withTransactionAsync(async () => {
      await db.execAsync(sql);
    });
    current++;
    await db.execAsync(`PRAGMA user_version = ${current}`);
  }
}

/** Columns that exist for each table, used to sanitise imports. */
export async function tableColumns(table: string): Promise<Set<string>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${JSON.stringify(table)})`);
  return new Set(rows.map((r) => r.name));
}

export type DB = SQLite.SQLiteDatabase;
