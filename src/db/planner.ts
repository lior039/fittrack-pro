import { createId } from '../lib/id'
import { deleteRecord, putRecord, readAll } from './index'
import type { PlannerEntry } from './types'

export async function listPlanner(dbName?: string): Promise<PlannerEntry[]> {
  const entries = await readAll<PlannerEntry>('planner', dbName)
  return entries.sort((a, b) => a.date.localeCompare(b.date))
}

export async function listPlannerRange(
  from: string,
  to: string,
  dbName?: string,
): Promise<PlannerEntry[]> {
  const entries = await listPlanner(dbName)
  return entries.filter((entry) => entry.date >= from && entry.date <= to)
}

export async function savePlannerEntry(entry: PlannerEntry, dbName?: string): Promise<void> {
  await putRecord('planner', entry, dbName)
}

export async function deletePlannerEntry(id: string, dbName?: string): Promise<void> {
  await deleteRecord('planner', id, dbName)
}

export function newPlannerEntry(
  date: string,
  routineId: string | null,
  title: string,
): PlannerEntry {
  return {
    id: createId('plan'),
    date,
    routineId,
    title,
    createdAt: new Date().toISOString(),
  }
}

/** Replaces any entry for the same day so a day holds a single planned session. */
export async function scheduleDay(
  date: string,
  routineId: string | null,
  title: string,
  dbName?: string,
): Promise<PlannerEntry> {
  const existing = await listPlannerRange(date, date, dbName)
  for (const entry of existing) await deletePlannerEntry(entry.id, dbName)
  const entry = newPlannerEntry(date, routineId, title)
  await savePlannerEntry(entry, dbName)
  return entry
}
