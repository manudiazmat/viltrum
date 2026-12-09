import type { SQLiteDatabase } from 'expo-sqlite';
import { MIGRATIONS, SCHEMA_VERSION } from './schema';
import { seedDatabase } from './seed';

/**
 * Browser build only (web preview / artifact). The iPhone app uses expo-sqlite.
 *
 * expo-sqlite on the web needs SharedArrayBuffer and cross-origin isolation
 * headers, which a hosted preview cannot set. Here the same schema runs on
 * sql.js (SQLite compiled to plain JavaScript, no WebAssembly), behind an
 * adapter with the subset of the expo-sqlite API the repositories use.
 * The database is saved to this browser's localStorage after each write.
 */

type Param = string | number | null | boolean | undefined;
const KEY = 'viltrum.web.db.v1';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const initSqlJs = require('sql.js/dist/sql-asm-memory-growth.js') as (cfg?: object) => Promise<{ Database: new (data?: Uint8Array) => RawDb }>;

interface RawStatement {
  bind(values: Param[]): boolean;
  step(): boolean;
  getAsObject(): Record<string, unknown>;
  free(): void;
}
interface RawDb {
  exec(sql: string): unknown;
  run(sql: string, params?: Param[]): void;
  prepare(sql: string): RawStatement;
  getRowsModified(): number;
  export(): Uint8Array;
}

function flatten(params: unknown[]): Param[] {
  if (params.length === 1 && Array.isArray(params[0])) return (params[0] as Param[]).map(norm);
  return (params as Param[]).map(norm);
}
const norm = (v: Param): Param => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v);

function toB64(bytes: Uint8Array) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromB64(b64: string) {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

function load(): Uint8Array | undefined {
  try {
    const raw = globalThis.localStorage?.getItem(KEY);
    return raw ? fromB64(raw) : undefined;
  } catch {
    return undefined;
  }
}

class WebDatabase {
  private depth = 0;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  constructor(private raw: RawDb) {}

  private touch() {
    if (this.depth > 0) return;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      try {
        globalThis.localStorage?.setItem(KEY, toB64(this.raw.export()));
      } catch {
        // storage full or unavailable: the session keeps working in memory
      }
    }, 250);
  }

  async execAsync(sql: string) {
    this.raw.exec(sql);
    this.touch();
  }

  async runAsync(sql: string, ...params: unknown[]) {
    this.raw.run(sql, flatten(params));
    const changes = this.raw.getRowsModified();
    const last = this.all<{ id: number }>('SELECT last_insert_rowid() AS id', [])[0]?.id ?? 0;
    this.touch();
    return { changes, lastInsertRowId: last };
  }

  private all<T>(sql: string, params: Param[]): T[] {
    const st = this.raw.prepare(sql);
    try {
      if (params.length) st.bind(params);
      const out: T[] = [];
      while (st.step()) out.push(st.getAsObject() as T);
      return out;
    } finally {
      st.free();
    }
  }

  async getAllAsync<T>(sql: string, ...params: unknown[]): Promise<T[]> {
    return this.all<T>(sql, flatten(params));
  }

  async getFirstAsync<T>(sql: string, ...params: unknown[]): Promise<T | null> {
    return this.all<T>(sql, flatten(params))[0] ?? null;
  }

  async withTransactionAsync(task: () => Promise<void>) {
    if (this.depth > 0) {
      await task();
      return;
    }
    this.raw.exec('BEGIN');
    this.depth++;
    try {
      await task();
      this.depth--;
      this.raw.exec('COMMIT');
    } catch (e) {
      this.depth--;
      try {
        this.raw.exec('ROLLBACK');
      } catch {
        // already rolled back
      }
      throw e;
    }
    this.touch();
  }
}

let dbPromise: Promise<SQLiteDatabase> | null = null;

export function getDb(): Promise<SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const SQL = await initSqlJs();
      const raw = new SQL.Database(load());
      const db = new WebDatabase(raw) as unknown as SQLiteDatabase;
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

async function migrate(db: SQLiteDatabase) {
  await db.execAsync('PRAGMA foreign_keys = ON;');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let current = row?.user_version ?? 0;
  while (current < SCHEMA_VERSION) {
    // WAL is meaningless in memory; strip it so sql.js does not complain.
    const sql = MIGRATIONS[current].replace(/PRAGMA journal_mode = WAL;/g, '');
    await db.withTransactionAsync(async () => {
      await db.execAsync(sql);
    });
    current++;
    await db.execAsync(`PRAGMA user_version = ${current}`);
  }
}

export async function tableColumns(table: string): Promise<Set<string>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${JSON.stringify(table)})`);
  return new Set(rows.map((r) => r.name));
}

export type DB = SQLiteDatabase;
