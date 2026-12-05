import { DB_VERSION, readAll, replaceAllAtomic } from './index'
import { STORE_NAMES, type StoreName } from './types'

export const BACKUP_FORMAT = 'fittrack-pro-backup'
export const BACKUP_VERSION = 1

export interface BackupFile {
  format: typeof BACKUP_FORMAT
  version: number
  dbVersion: number
  exportedAt: string
  appVersion: string
  stores: Partial<Record<StoreName, unknown[]>>
}

export async function createBackup(appVersion = '1.0.0', dbName?: string): Promise<BackupFile> {
  const stores: Partial<Record<StoreName, unknown[]>> = {}
  for (const store of STORE_NAMES) {
    stores[store] = await readAll<unknown>(store, dbName)
  }
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    dbVersion: DB_VERSION,
    exportedAt: new Date().toISOString(),
    appVersion,
    stores,
  }
}

export async function backupToJson(dbName?: string): Promise<string> {
  const backup = await createBackup(undefined, dbName)
  return JSON.stringify(backup, null, 2)
}

export class BackupError extends Error {}

/** Validates a backup string. Throws BackupError with a stable code. */
export function parseBackup(text: string): BackupFile {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new BackupError('invalid-json')
  }
  if (!parsed || typeof parsed !== 'object') throw new BackupError('invalid-json')
  const candidate = parsed as Partial<BackupFile>
  if (candidate.format !== BACKUP_FORMAT) throw new BackupError('wrong-format')
  if (typeof candidate.version !== 'number' || candidate.version > BACKUP_VERSION) {
    throw new BackupError('unsupported-version')
  }
  if (!candidate.stores || typeof candidate.stores !== 'object') throw new BackupError('missing-stores')

  const stores: Partial<Record<StoreName, unknown[]>> = {}
  for (const store of STORE_NAMES) {
    const values = (candidate.stores as Record<string, unknown>)[store]
    if (!Array.isArray(values)) continue
    stores[store] = values.filter((value) => value && typeof value === 'object')
  }
  if (Object.keys(stores).length === 0) throw new BackupError('missing-stores')

  return {
    format: BACKUP_FORMAT,
    version: candidate.version,
    dbVersion: typeof candidate.dbVersion === 'number' ? candidate.dbVersion : DB_VERSION,
    exportedAt: typeof candidate.exportedAt === 'string' ? candidate.exportedAt : '',
    appVersion: typeof candidate.appVersion === 'string' ? candidate.appVersion : '',
    stores,
  }
}

/**
 * Replaces the given stores with the backup content. Callers must confirm with
 * the user first, because existing records in those stores are removed.
 */
export async function restoreBackup(json: string, dbName?: string): Promise<number> {
  const backup = parseBackup(json)
  await replaceAllAtomic(backup.stores, dbName)
  return Object.values(backup.stores).reduce((total, values) => total + (values?.length ?? 0), 0)
}

/** Records and counts for the backup summary shown before restoring. */
export function backupSummary(backup: BackupFile): { store: StoreName; count: number }[] {
  return STORE_NAMES.map((store) => ({ store, count: backup.stores[store]?.length ?? 0 })).filter(
    (entry) => entry.count > 0,
  )
}
