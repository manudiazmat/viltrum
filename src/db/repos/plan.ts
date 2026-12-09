import { REST_SPORT_ID } from '../../domain/sports';
import { addDays, startOfWeek } from '../../domain/time';
import type { ISODate, PlannedActivity, WeekTemplate, WeekTemplateDay } from '../../domain/types';
import { getDb } from '../client';
import { notifyChange } from '../events';
import { bool, int, newId } from '../ids';

const mapPlanned = (r: Record<string, unknown>): PlannedActivity => ({
  id: String(r.id),
  date: String(r.date),
  time: (r.time as string | null) ?? null,
  sportId: String(r.sport_id),
  title: String(r.title),
  durationMin: (r.duration_min as number | null) ?? null,
  description: String(r.description ?? ''),
  objective: String(r.objective ?? ''),
  routineId: (r.routine_id as string | null) ?? null,
  notes: String(r.notes ?? ''),
  isRest: bool(r.is_rest),
  sessionId: (r.session_id as string | null) ?? null,
  templateDayId: (r.template_day_id as string | null) ?? null,
});

export async function listPlanned(from: ISODate, to: ISODate): Promise<PlannedActivity[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Record<string, unknown>>(
    `SELECT p.* FROM planned_activities p
     LEFT JOIN training_sessions s ON s.id = p.session_id
     WHERE p.date BETWEEN ? AND ?
     ORDER BY p.date, p.is_rest, COALESCE(p.time, '99:99')`,
    from, to,
  );
  return rows.map(mapPlanned);
}

export async function getPlanned(id: string): Promise<PlannedActivity | null> {
  const db = await getDb();
  const r = await db.getFirstAsync<Record<string, unknown>>('SELECT * FROM planned_activities WHERE id = ?', id);
  return r ? mapPlanned(r) : null;
}

/** Next planned (non-rest, not completed) activity from today on. */
export async function nextPlanned(today: ISODate): Promise<PlannedActivity | null> {
  const db = await getDb();
  const r = await db.getFirstAsync<Record<string, unknown>>(
    `SELECT * FROM planned_activities WHERE date >= ? AND is_rest = 0 AND session_id IS NULL
     ORDER BY date, COALESCE(time, '99:99') LIMIT 1`,
    today,
  );
  return r ? mapPlanned(r) : null;
}

export async function savePlanned(p: Omit<PlannedActivity, 'id' | 'sessionId' | 'templateDayId'> & { id?: string }): Promise<string> {
  const db = await getDb();
  const id = p.id ?? newId();
  await db.runAsync(
    `INSERT INTO planned_activities (id, date, time, sport_id, title, duration_min, description, objective, routine_id, notes, is_rest)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)
     ON CONFLICT(id) DO UPDATE SET date=excluded.date, time=excluded.time, sport_id=excluded.sport_id, title=excluded.title,
       duration_min=excluded.duration_min, description=excluded.description, objective=excluded.objective,
       routine_id=excluded.routine_id, notes=excluded.notes, is_rest=excluded.is_rest`,
    id, p.date, p.time, p.isRest ? REST_SPORT_ID : p.sportId, p.title.trim() || 'Entrenamiento', p.durationMin, p.description, p.objective, p.routineId, p.notes, int(p.isRest),
  );
  notifyChange('plan');
  return id;
}

export async function duplicatePlanned(id: string, toDate?: ISODate): Promise<string | null> {
  const p = await getPlanned(id);
  if (!p) return null;
  return savePlanned({ ...p, id: undefined, date: toDate ?? p.date });
}

export async function reschedulePlanned(id: string, date: ISODate, time: string | null) {
  const db = await getDb();
  await db.runAsync('UPDATE planned_activities SET date = ?, time = ? WHERE id = ?', date, time, id);
  notifyChange('plan');
}

export async function markAsRest(id: string) {
  const db = await getDb();
  await db.runAsync("UPDATE planned_activities SET is_rest = 1, sport_id = ?, title = 'Descanso', routine_id = NULL, time = NULL WHERE id = ? AND session_id IS NULL", REST_SPORT_ID, id);
  notifyChange('plan');
}

export async function deletePlanned(id: string) {
  const db = await getDb();
  await db.runAsync('DELETE FROM planned_activities WHERE id = ?', id);
  notifyChange('plan');
}

export async function linkPlannedToSession(plannedId: string, sessionId: string) {
  const db = await getDb();
  await db.runAsync('UPDATE planned_activities SET session_id = ? WHERE id = ?', sessionId, plannedId);
  notifyChange('plan');
}

// ── Weekly templates ───────────────────────────────────────────────────────

export async function getActiveTemplate(): Promise<{ template: WeekTemplate; days: WeekTemplateDay[] } | null> {
  const db = await getDb();
  const t = await db.getFirstAsync<Record<string, unknown>>('SELECT * FROM week_templates WHERE active = 1 LIMIT 1');
  if (!t) return null;
  const days = await db.getAllAsync<Record<string, unknown>>('SELECT * FROM week_template_days WHERE template_id = ? ORDER BY weekday, is_rest', String(t.id));
  return {
    template: { id: String(t.id), name: String(t.name), active: true },
    days: days.map((d) => ({
      id: String(d.id),
      templateId: String(d.template_id),
      weekday: Number(d.weekday),
      sportId: String(d.sport_id),
      title: String(d.title),
      routineId: (d.routine_id as string | null) ?? null,
      time: (d.time as string | null) ?? null,
      durationMin: (d.duration_min as number | null) ?? null,
      objective: String(d.objective ?? ''),
      isRest: bool(d.is_rest),
    })),
  };
}

export async function saveTemplateDay(d: Omit<WeekTemplateDay, 'id'> & { id?: string }) {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO week_template_days (id, template_id, weekday, sport_id, title, routine_id, time, duration_min, objective, is_rest)
     VALUES (?,?,?,?,?,?,?,?,?,?)
     ON CONFLICT(id) DO UPDATE SET weekday=excluded.weekday, sport_id=excluded.sport_id, title=excluded.title, routine_id=excluded.routine_id,
       time=excluded.time, duration_min=excluded.duration_min, objective=excluded.objective, is_rest=excluded.is_rest`,
    d.id ?? newId(), d.templateId, d.weekday, d.isRest ? REST_SPORT_ID : d.sportId, d.title.trim() || 'Entrenamiento', d.routineId, d.time, d.durationMin, d.objective, int(d.isRest),
  );
  notifyChange('plan');
}

export async function deleteTemplateDay(id: string) {
  const db = await getDb();
  await db.runAsync('DELETE FROM week_template_days WHERE id = ?', id);
  notifyChange('plan');
}

/**
 * Fills a week from the active template. Existing activities on a day are
 * kept; only days with nothing planned receive the template's entries,
 * so applying twice never duplicates.
 */
export async function applyTemplateToWeek(anyDay: ISODate): Promise<number> {
  const tpl = await getActiveTemplate();
  if (!tpl) return 0;
  const db = await getDb();
  const monday = startOfWeek(anyDay);
  let created = 0;
  await db.withTransactionAsync(async () => {
    for (let wd = 1; wd <= 7; wd++) {
      const date = addDays(monday, wd - 1);
      const existing = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) n FROM planned_activities WHERE date = ?', date);
      if ((existing?.n ?? 0) > 0) continue;
      for (const d of tpl.days.filter((x) => x.weekday === wd)) {
        await db.runAsync(
          'INSERT INTO planned_activities (id, date, time, sport_id, title, duration_min, objective, routine_id, is_rest, template_day_id) VALUES (?,?,?,?,?,?,?,?,?,?)',
          newId(), date, d.time, d.sportId, d.title, d.durationMin, d.objective, d.routineId, int(d.isRest), d.id,
        );
        created++;
      }
    }
  });
  notifyChange('plan');
  return created;
}
