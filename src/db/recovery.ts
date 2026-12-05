import { createId } from '../lib/id'
import { putRecord, readAll } from './index'
import type { RecoveryRecord } from './types'

export async function listRecovery(dbName?: string): Promise<RecoveryRecord[]> {
  const entries = await readAll<RecoveryRecord>('recovery', dbName)
  return entries.sort((a, b) => b.date.localeCompare(a.date))
}

export async function latestRecovery(dbName?: string): Promise<RecoveryRecord | null> {
  const entries = await listRecovery(dbName)
  return entries[0] ?? null
}

export async function recoveryForDate(
  date: string,
  dbName?: string,
): Promise<RecoveryRecord | null> {
  const entries = await readAll<RecoveryRecord>('recovery', dbName)
  return entries.find((entry) => entry.date === date) ?? null
}

/** Upserts by date so one day keeps a single recovery record. */
export async function saveRecovery(
  input: Omit<RecoveryRecord, 'id'> & { id?: string },
  dbName?: string,
): Promise<RecoveryRecord> {
  const existing = await recoveryForDate(input.date, dbName)
  const record: RecoveryRecord = {
    ...input,
    id: input.id ?? existing?.id ?? createId('recovery'),
  }
  await putRecord('recovery', record, dbName)
  return record
}

export async function recoveryLastDays(days: number, dbName?: string): Promise<RecoveryRecord[]> {
  const entries = await listRecovery(dbName)
  return entries.slice(0, Math.max(0, days))
}
