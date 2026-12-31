import { deleteRecord, putRecord, readAll, readRecord } from '../db'
import type { DatedRecord } from '../db/types'
import { createRun, restore, summarize, type RunState, type RunSummary } from './engine'
import { nextPosition } from './curriculum'
import { normalizeProfile, type FightProfile } from './safety'

export type SelfAnswer = 'yes' | 'partly' | 'no'

export interface FightSessionRecord extends DatedRecord {
  /** Stable id created when the session started; saving again overwrites, never duplicates. */
  timelineId: string
  timelineVersion: number
  planRevision: string
  source: RunState['timeline']['source']
  title: string
  discipline: string
  stance: string
  startedAt: string
  endedAt: string
  timeZone: string
  status: 'completed' | 'ended-early'
  plannedSec: number
  practicedSec: number
  activeSec: number
  restSec: number
  roundsCompleted: number
  roundsPlanned: number
  intervals: RunSummary['blocks']
  pauses: number
  effort: number | null
  selfChecks: { question: string; answer: SelfAnswer }[]
  notes: string
  planRef: { week: number; slot: number } | null
  createdAt: string
  updatedAt: string
}

export const DEFAULT_TIME_ZONE = 'Asia/Jerusalem'

export function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || DEFAULT_TIME_ZONE
  } catch {
    return DEFAULT_TIME_ZONE
  }
}

/** Local training date (YYYY-MM-DD) of an instant in the given IANA time zone. */
export function localDateKey(date: Date, timeZone = deviceTimeZone()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

/* -------------------------------------------------------------- profile */

export async function loadProfile(dbName?: string): Promise<FightProfile> {
  return normalizeProfile(await readRecord<FightProfile>('fightState', 'profile', dbName))
}

export async function saveProfile(profile: FightProfile, dbName?: string): Promise<FightProfile> {
  const next = normalizeProfile({ ...profile, updatedAt: new Date().toISOString() })
  await putRecord('fightState', next, dbName)
  return next
}

/* ---------------------------------------------------------- active run */

interface ActiveRecord {
  id: 'active'
  run: RunState
}

export async function loadActiveRun(dbName?: string): Promise<RunState | null> {
  const record = await readRecord<ActiveRecord>('fightState', 'active', dbName)
  if (!record || !record.run || !record.run.timeline || !Array.isArray(record.run.timeline.blocks)) return null
  return restore(record.run)
}

export async function saveActiveRun(run: RunState, dbName?: string): Promise<void> {
  await putRecord('fightState', { id: 'active', run } satisfies ActiveRecord, dbName)
}

export async function clearActiveRun(dbName?: string): Promise<void> {
  await deleteRecord('fightState', 'active', dbName)
}

/** Returns the existing active run if one exists (one session at a time), else creates it. */
export async function beginRun(id: string, timeline: RunState['timeline'], dbName?: string): Promise<RunState> {
  const existing = await loadActiveRun(dbName)
  if (existing && existing.status !== 'completed' && existing.status !== 'ended-early') return existing
  const run = createRun(id, timeline)
  await saveActiveRun(run, dbName)
  return run
}

/* ------------------------------------------------------------- history */

export function buildRecord(
  run: RunState,
  nowMs: number,
  extras: { effort?: number | null; selfChecks?: FightSessionRecord['selfChecks']; notes?: string } = {},
  timeZone = deviceTimeZone(),
): FightSessionRecord {
  const summary = summarize(run, nowMs)
  const started = run.startedAt ?? new Date().toISOString()
  const ended = run.endedAt ?? new Date().toISOString()
  const now = new Date().toISOString()
  return {
    id: run.id,
    date: localDateKey(new Date(started), timeZone),
    timelineId: run.timeline.id,
    timelineVersion: run.timeline.version,
    planRevision: run.timeline.planRevision,
    source: run.timeline.source,
    title: run.timeline.title,
    discipline: run.timeline.discipline,
    stance: run.timeline.stance,
    startedAt: started,
    endedAt: ended,
    timeZone,
    status: run.status === 'completed' ? 'completed' : 'ended-early',
    plannedSec: summary.plannedSec,
    practicedSec: summary.practicedSec,
    activeSec: summary.activeSec,
    restSec: summary.restSec,
    roundsCompleted: summary.roundsCompleted,
    roundsPlanned: summary.roundsPlanned,
    intervals: summary.blocks,
    pauses: run.pauses,
    effort: extras.effort ?? null,
    selfChecks: extras.selfChecks ?? [],
    notes: (extras.notes ?? '').slice(0, 500),
    planRef: run.timeline.planRef,
    createdAt: now,
    updatedAt: now,
  }
}

export async function listSessions(dbName?: string): Promise<FightSessionRecord[]> {
  const all = await readAll<FightSessionRecord>('fightSessions', dbName)
  return all.sort((a, b) => b.startedAt.localeCompare(a.startedAt))
}

/**
 * Idempotent save keyed by the session id. Re-saving keeps createdAt and merges feedback.
 * Plan progress advances at most once per session id.
 */
export async function saveSession(record: FightSessionRecord, dbName?: string): Promise<FightSessionRecord> {
  const existing = await readRecord<FightSessionRecord>('fightSessions', record.id, dbName)
  const merged: FightSessionRecord = existing
    ? {
        ...existing,
        ...record,
        createdAt: existing.createdAt,
        effort: record.effort ?? existing.effort,
        selfChecks: record.selfChecks.length > 0 ? record.selfChecks : existing.selfChecks,
        notes: record.notes || existing.notes,
        updatedAt: new Date().toISOString(),
      }
    : record
  await putRecord('fightSessions', merged, dbName)

  if (merged.status === 'completed' && merged.planRef) {
    const profile = await loadProfile(dbName)
    if (!profile.plan.completedSessionIds.includes(merged.id)) {
      const atCurrent = profile.plan.week === merged.planRef.week && profile.plan.slot === merged.planRef.slot
      const position = atCurrent ? nextPosition(profile.plan.week, profile.plan.slot) : profile.plan
      await saveProfile(
        {
          ...profile,
          plan: {
            week: position.week,
            slot: position.slot,
            completedSessionIds: [...profile.plan.completedSessionIds, merged.id].slice(-500),
          },
        },
        dbName,
      )
    }
  }
  return merged
}

export async function deleteSession(id: string, dbName?: string): Promise<void> {
  await deleteRecord('fightSessions', id, dbName)
}

/* ----------------------------------------------------------- favorites */

interface ListRecord {
  id: 'favorites' | 'customCombos'
  items: unknown[]
}

export async function loadFavorites(dbName?: string): Promise<string[]> {
  const record = await readRecord<ListRecord>('fightState', 'favorites', dbName)
  return Array.isArray(record?.items) ? record.items.filter((x): x is string => typeof x === 'string') : []
}

export async function toggleFavorite(id: string, dbName?: string): Promise<string[]> {
  const current = await loadFavorites(dbName)
  const items = current.includes(id) ? current.filter((x) => x !== id) : [...current, id]
  await putRecord('fightState', { id: 'favorites', items } satisfies ListRecord, dbName)
  return items
}

export interface CustomCombo {
  id: string
  name: string
  seq: string[]
  createdAt: string
}

export async function loadCustomCombos(dbName?: string): Promise<CustomCombo[]> {
  const record = await readRecord<ListRecord>('fightState', 'customCombos', dbName)
  if (!Array.isArray(record?.items)) return []
  return record.items.filter(
    (x): x is CustomCombo =>
      !!x && typeof x === 'object' && Array.isArray((x as CustomCombo).seq) && typeof (x as CustomCombo).id === 'string',
  )
}

/** Callers must validate the sequence first; stored combos are re-validated on every use. */
export async function saveCustomCombos(items: CustomCombo[], dbName?: string): Promise<void> {
  await putRecord('fightState', { id: 'customCombos', items } satisfies ListRecord, dbName)
}

/* ---------------------------------------------------------------- XP */

export const LEVEL_BANDS = [
  { from: 1, to: 10, label: 'יסודות' },
  { from: 11, to: 20, label: 'תרגול מתחילים' },
  { from: 21, to: 35, label: 'תרגול ביניים' },
  { from: 36, to: 50, label: 'תרגול מתקדם' },
  { from: 51, to: Infinity, label: 'אתגרים מתמשכים' },
]

/**
 * XP is derived from history, so each qualifying event counts exactly once and
 * deleting a record removes its XP. Rest days never cost anything.
 */
export function computeXp(sessions: FightSessionRecord[]): { xp: number; level: number; band: string } {
  let xp = 0
  for (const s of sessions) {
    if (s.status === 'completed') xp += 20
    else if (s.practicedSec >= 300) xp += 8
    if (s.selfChecks.length > 0) xp += 5
    if (s.effort !== null) xp += 2
  }
  const level = Math.floor(xp / 50) + 1
  const band = LEVEL_BANDS.find((b) => level >= b.from && level <= b.to)?.label ?? ''
  return { xp, level, band }
}

/* ----------------------------------------------------------- readiness */

export interface ReadinessRecord {
  id: 'readiness'
  /** Set after a safety stop; cleared only by an intentional fresh readiness check. */
  requireCheck: boolean
  date: string | null
  answer: 'good' | 'tired' | 'sore' | 'pain' | null
  updatedAt: string
}

export async function loadReadiness(dbName?: string): Promise<ReadinessRecord> {
  const r = await readRecord<ReadinessRecord>('fightState', 'readiness', dbName)
  return {
    id: 'readiness',
    requireCheck: r?.requireCheck === true,
    date: typeof r?.date === 'string' ? r.date : null,
    answer: r?.answer ?? null,
    updatedAt: r?.updatedAt ?? '',
  }
}

export async function saveReadiness(patch: Partial<ReadinessRecord>, dbName?: string): Promise<ReadinessRecord> {
  const next = { ...(await loadReadiness(dbName)), ...patch, id: 'readiness' as const, updatedAt: new Date().toISOString() }
  await putRecord('fightState', next, dbName)
  return next
}

/* -------------------------------------------------------- offline evidence */

export interface OfflineRecord {
  id: 'offline'
  /** Build id (main script URL) and time of the last app start with no network. */
  lastOfflineLaunch: { build: string; at: string } | null
  verified: { build: string; at: string; files: number; bytes: number } | null
}

export function currentBuild(): string {
  if (typeof document === 'undefined') return 'test'
  const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]')
  return script?.src.split('/').pop() ?? 'dev'
}

export async function loadOffline(dbName?: string): Promise<OfflineRecord> {
  const r = await readRecord<OfflineRecord>('fightState', 'offline', dbName)
  return { id: 'offline', lastOfflineLaunch: r?.lastOfflineLaunch ?? null, verified: r?.verified ?? null }
}

export async function saveOffline(patch: Partial<OfflineRecord>, dbName?: string): Promise<OfflineRecord> {
  const next = { ...(await loadOffline(dbName)), ...patch, id: 'offline' as const }
  await putRecord('fightState', next, dbName)
  return next
}

/** Called at app start: real evidence that this build opened with no network. */
export async function markOfflineLaunchIfOffline(): Promise<void> {
  if (typeof navigator === 'undefined' || navigator.onLine) return
  await saveOffline({ lastOfflineLaunch: { build: currentBuild(), at: new Date().toISOString() } })
}
