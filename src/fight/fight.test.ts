import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { TECHNIQUES, getTechnique, physicalSide } from './catalog'
import { CATEGORY_TARGETS, DRILLS } from './drills'
import { SESSIONS } from './curriculum'
import {
  checkTechnique,
  createDefaultProfile,
  normalizeProfile,
  structuralProblems,
  validateSequence,
  type FightProfile,
} from './safety'
import {
  compileDefenseDrill,
  compilePlan,
  compileRecovery,
  cueAllowed,
  resolvePool,
  speechSec,
  type Timeline,
} from './timeline'
import {
  checkpoint,
  createRun,
  endEarly,
  extendRest,
  locate,
  pause,
  positionMs,
  restore,
  resume,
  skip,
  start,
  summarize,
  tick,
} from './engine'
import {
  beginRun,
  buildRecord,
  computeXp,
  listSessions,
  loadActiveRun,
  loadProfile,
  localDateKey,
  saveActiveRun,
  saveProfile,
  saveSession,
} from './store'
import { closeDb, openDb, putRecord, readAll } from '../db'

const ISO = '2026-12-31T10:00:00.000Z'
const profile = (patch: Partial<FightProfile> = {}): FightProfile => ({ ...createDefaultProfile(), ...patch })
const first = (p = profile()): Timeline => compilePlan(1, 0, p, { minutes: 20 }) as Timeline

/* --------------------------------------------------------------- catalog */

describe('catalog and drills', () => {
  it('has unique technique ids and valid prerequisite references', () => {
    const ids = TECHNIQUES.map((t) => t.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const t of TECHNIQUES) {
      for (const p of t.prerequisites) expect(getTechnique(p), `${t.id} -> ${p}`).toBeDefined()
      if (t.substitute) expect(getTechnique(t.substitute)).toBeDefined()
      expect(t.he.length).toBeGreaterThan(0)
      expect(t.review).toBe('draft')
    }
  })

  it('has no prerequisite cycles', () => {
    const visit = (id: string, path: string[]): void => {
      expect(path.includes(id), `cycle ${[...path, id].join('>')}`).toBe(false)
      for (const p of getTechnique(id)?.prerequisites ?? []) visit(p, [...path, id])
    }
    for (const t of TECHNIQUES) visit(t.id, [])
  })

  it('meets the 150 drill target with category counts and no duplicate sequences', () => {
    expect(DRILLS.length).toBeGreaterThanOrEqual(150)
    for (const [category, target] of Object.entries(CATEGORY_TARGETS)) {
      expect(DRILLS.filter((d) => d.category === category).length, category).toBe(target)
    }
    const keys = DRILLS.map((d) => [d.seq.join('>'), d.alt?.join('>') ?? ''].join('|'))
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('every drill references known techniques and is structurally valid', () => {
    for (const d of DRILLS) {
      for (const id of [...d.seq, ...(d.alt ?? [])]) expect(getTechnique(id), `${d.id}:${id}`).toBeDefined()
      expect(structuralProblems(d.seq), d.id).toEqual([])
      if (d.alt) expect(structuralProblems(d.alt), `${d.id} alt`).toEqual([])
    }
  })

  it('resolves lead/rear by stance, independent of layout', () => {
    expect(physicalSide('lead', 'orthodox')).toBe('left')
    expect(physicalSide('rear', 'orthodox')).toBe('right')
    expect(physicalSide('lead', 'southpaw')).toBe('right')
    expect(physicalSide('rear', 'southpaw')).toBe('left')
  })
})

/* ---------------------------------------------------------------- safety */

describe('safety rules', () => {
  const p = profile()
  const opts = { context: 'shadow' as const, week: 12 }

  it('blocks high and low kicks always, even with everything confirmed', () => {
    const allOn = profile({
      middleKick: { comfortable: true, learned: true, bagAreaSuitable: true, spaceClear: true },
      space: 'large',
      learned: TECHNIQUES.map((t) => t.id),
    })
    expect(checkTechnique('high-kick', allOn, opts)).toEqual({ ok: false, reason: 'high-kick-disabled' })
    expect(checkTechnique('low-kick', allOn, opts)).toEqual({ ok: false, reason: 'low-kick-bag-too-high' })
    expect(checkTechnique('middle-kick', allOn, opts).ok).toBe(true)
  })

  it('requires all four middle-kick confirmations', () => {
    const partial = profile({ middleKick: { comfortable: true, learned: true, bagAreaSuitable: false, spaceClear: true } })
    expect(checkTechnique('middle-kick', partial, opts)).toEqual({ ok: false, reason: 'middle-kick-not-confirmed' })
    expect(checkTechnique('teep', p, opts).ok).toBe(false)
  })

  it('keeps knees and checks shadow-only and treats unknown ids as unavailable', () => {
    expect(checkTechnique('knee-shadow', p, { context: 'bag', week: 12 }).ok).toBe(false)
    expect(checkTechnique('check', p, { context: 'bag', week: 12 }).ok).toBe(false)
    expect(checkTechnique('check', p, opts).ok).toBe(true)
    expect(checkTechnique('flying-knee', p, opts)).toEqual({ ok: false, reason: 'unknown-technique' })
  })

  it('offers a valid hands-only substitute for the seed kick sequence', () => {
    const result = validateSequence(['jab', 'step-back', 'middle-kick', 'reset-stance'], p, opts)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.substitute).toEqual(['jab', 'step-back', 'cross', 'reset-stance'])
  })

  it('validates the seed examples', () => {
    expect(validateSequence(['jab', 'guard-return', 'step-back'], p, opts).ok).toBe(true)
    expect(validateSequence(['jab', 'jab', 'cross', 'reset-stance'], p, opts).ok).toBe(true)
    expect(validateSequence(['jab', 'cross', 'lead-hook', 'angle-exit'], p, { context: 'shadow', week: 5 }).ok).toBe(true)
    // Before the lead hook lesson it is rejected.
    expect(validateSequence(['jab', 'cross', 'lead-hook', 'angle-exit'], p, { context: 'shadow', week: 2 }).ok).toBe(false)
    expect(validateSequence(['cue-straight', 'parry', 'jab', 'guard-return'], p, opts).ok).toBe(true)
    expect(validateSequence(['cue-kick', 'check', 'reset-stance', 'guard'], p, opts).ok).toBe(true)
    // Never on the bag.
    expect(validateSequence(['cue-kick', 'check', 'guard'], p, { context: 'bag', week: 12 }).ok).toBe(false)
  })

  it('rejects sequences that do not end in recovery and awkward same-hand chains', () => {
    expect(structuralProblems(['jab', 'cross'])).toContainEqual({ kind: 'no-recovery' })
    expect(structuralProblems(['cross', 'rear-hook', 'guard-return'])).toContainEqual({ kind: 'awkward-transition', at: 1 })
  })

  it('normalizes malformed profile data to safe defaults', () => {
    const n = normalizeProfile({ stance: 'sideways', minutes: 999, middleKick: 'yes' } as unknown as FightProfile)
    expect(n.stance).toBe('unsure')
    expect(n.minutes).toBe(20)
    expect(n.middleKick.comfortable).toBe(false)
  })

  it('a previously valid kick call is suppressed at playback after kicks are disabled', () => {
    const allowed = profile({
      middleKick: { comfortable: true, learned: true, bagAreaSuitable: true, spaceClear: true },
      space: 'large',
    })
    const tl = compilePlan(8, 0, allowed, { minutes: 20 }) as Timeline
    const kickCue = tl.blocks.flatMap((b) => b.cues.map((c) => ({ b, c }))).find(({ c }) => c.seq?.includes('middle-kick'))
    expect(kickCue).toBeDefined()
    if (kickCue) {
      expect(cueAllowed(kickCue.c, kickCue.b, allowed)).toBe(true)
      expect(cueAllowed(kickCue.c, kickCue.b, allowed, { noKicks: true, noBag: false })).toBe(false)
      expect(cueAllowed(kickCue.c, kickCue.b, profile())).toBe(false)
    }
  })

  it('falls back to a valid pool when every entry is blocked', () => {
    // Virtual cues and checks have no bag substitute, so they are dropped on the bag.
    const r = resolvePool(['th-04', 'df-01'], profile(), 'bag', { noKicks: true, noBag: false }, 12)
    expect(r.calls).toEqual([])
    expect(r.dropped).toBe(2)
  })
})

/* --------------------------------------------------------------- timeline */

describe('timeline compiler', () => {
  it('compiles the first session to exactly 1200 seconds in the required order', () => {
    const tl = first()
    expect(tl.totalSec).toBe(1200)
    expect(tl.blocks.map((b) => b.durationSec)).toEqual([300, 180, 120, 60, 120, 60, 120, 240])
    expect(tl.blocks.map((b) => b.kind)).toEqual([
      'warmup', 'instruction', 'round', 'rest', 'round', 'rest', 'round', 'cooldown',
    ])
    expect(tl.blocks.map((b) => b.context)).toEqual(['none', 'shadow', 'shadow', 'none', 'bag', 'none', 'shadow', 'none'])
    expect(tl.title).toBe('לצאת מהטווח ולחזור לעמידה')
  })

  it('switching to shadow keeps the duration', () => {
    const tl = compilePlan(1, 0, profile(), { minutes: 20, day: { noKicks: false, noBag: true } }) as Timeline
    expect(tl.totalSec).toBe(1200)
    expect(tl.blocks.some((b) => b.context === 'bag')).toBe(false)
    expect(compilePlan(1, 0, profile({ hasBag: false }), { minutes: 20 })?.totalSec).toBe(1200)
  })

  it('announces remaining rounds correctly and has no rest after the last round', () => {
    const tl = first()
    const rests = tl.blocks.filter((b) => b.kind === 'rest')
    expect(rests[0]?.cues[0]?.text).toBe('מנוחה. נשארו שני סיבובים.')
    expect(rests[1]?.cues[0]?.text).toBe('מנוחה. נשאר סיבוב אחד.')
    expect(tl.blocks.at(-2)?.kind).toBe('round')
  })

  it('validates all 36 sessions at every duration with zero overlapping cues', () => {
    expect(SESSIONS).toHaveLength(36)
    for (const spec of SESSIONS) {
      for (const minutes of [15, 20, 30, 45, 60] as const) {
        const tl = compilePlan(spec.week, spec.slot, profile(), { minutes }) as Timeline
        expect(tl.totalSec, `${tl.id}`).toBe(minutes * 60)
        expect(tl.blocks.reduce((s, b) => s + b.durationSec, 0)).toBe(minutes * 60)
        expect(tl.notes.includes('fallback-pool'), `${tl.id} fallback`).toBe(false)
        for (const block of tl.blocks) {
          const sorted = [...block.cues].sort((a, b) => a.atSec - b.atSec)
          for (let i = 1; i < sorted.length; i += 1) {
            const prev = sorted[i - 1]!
            const cur = sorted[i]!
            // Speech of consecutive cues never overlaps.
            expect(cur.atSec + 0.01, `${block.id}@${cur.atSec}`).toBeGreaterThanOrEqual(prev.atSec + speechSec(prev.spoken, tl.tempo) - 0.05)
          }
          for (const cue of block.cues.filter((c) => c.kind === 'call' && c.seq)) {
            expect(cue.atSec + cue.spanSec, `${block.id} final seconds`).toBeLessThanOrEqual(block.durationSec)
          }
        }
      }
    }
  })

  it('generates 1,000 deterministic rounds with zero prohibited cues', () => {
    const profiles: FightProfile[] = [
      profile(),
      profile({ stance: 'southpaw' }),
      profile({ hasBag: false }),
      profile({ limitations: { shoulder: false, knee: true, back: false, ankle: false } }),
      profile({
        middleKick: { comfortable: true, learned: true, bagAreaSuitable: true, spaceClear: true },
        space: 'large',
      }),
    ]
    let rounds = 0
    let seed = 1
    const prohibited = new Set(['high-kick', 'low-kick'])
    while (rounds < 1000) {
      for (const p of profiles) {
        for (const spec of SESSIONS) {
          for (const noKicks of [false, true]) {
            const day = { noKicks, noBag: seed % 3 === 0 }
            const tl = compilePlan(spec.week, spec.slot, p, { minutes: 20, day, seed: seed++ }) as Timeline
            for (const block of tl.blocks) {
              if (block.kind === 'round') rounds += 1
              for (const cue of block.cues) {
                for (const id of cue.seq ?? []) {
                  expect(prohibited.has(id)).toBe(false)
                  const context = block.context === 'bag' ? 'bag' : 'shadow'
                  expect(checkTechnique(id, p, { context, day, week: spec.week }).ok, `${tl.id} ${id}`).toBe(true)
                  if (noKicks) expect(['kick', 'knee', 'check']).not.toContain(getTechnique(id)?.kind)
                }
              }
            }
          }
          if (rounds >= 1000) break
        }
        if (rounds >= 1000) break
      }
    }
    expect(rounds).toBeGreaterThanOrEqual(1000)
  })

  it('is deterministic for the same seed', () => {
    const a = compilePlan(4, 2, profile(), { minutes: 30, seed: 42 })
    const b = compilePlan(4, 2, profile(), { minutes: 30, seed: 42 })
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
  })

  it('compiles the 5-minute defense drill and recovery option', () => {
    expect(compileDefenseDrill(profile()).totalSec).toBe(300)
    expect(compileDefenseDrill(profile()).blocks.reduce((s, b) => s + b.durationSec, 0)).toBe(300)
    const rec = compileRecovery(profile())
    expect(rec.blocks.some((b) => b.kind === 'round')).toBe(false)
    expect(rec.blocks.reduce((s, b) => s + b.durationSec, 0)).toBe(900)
  })
})

/* ----------------------------------------------------------------- engine */

describe('session engine', () => {
  it('runs exactly 1200 seconds with a fake clock, starting after the glove countdown', () => {
    let s = createRun('r1', first())
    s = start(s, 1000, 20, ISO)
    expect(s.status).toBe('setup')
    s = tick(s, 20_999, ISO)
    expect(s.status).toBe('setup')
    expect(positionMs(s, 20_999)).toBe(0)
    s = tick(s, 21_000, ISO)
    expect(s.status).toBe('running')
    // A late tick still completes at the exact deadline.
    s = tick(s, 21_000 + 1_200_000 + 5_000, ISO)
    expect(s.status).toBe('completed')
    const sum = summarize(s, 0)
    expect(sum.practicedSec).toBe(1200)
    expect(sum.plannedSec).toBe(1200)
    expect(sum.roundsCompleted).toBe(3)
    expect(sum.restSec).toBe(120)
  })

  it('derives position from deadlines, not tick counts', () => {
    let s = start(createRun('r', first()), 0, 0, ISO)
    // Only two ticks over 400 seconds (throttled timers).
    s = tick(s, 1, ISO)
    s = tick(s, 500_000, ISO)
    expect(locate(s, positionMs(s, 500_000)).block.kind).toBe('round')
  })

  it('pause, resume with countdown, skip and early stop keep honest totals', () => {
    let s = start(createRun('r', first()), 0, 0, ISO)
    s = pause(s, 60_000)
    expect(s.status).toBe('paused')
    expect(positionMs(s, 500_000)).toBe(60_000) // paused time is not practice
    s = resume(s, 500_000, 3)
    expect(s.status).toBe('setup')
    s = tick(s, 503_000, ISO)
    expect(s.status).toBe('running')
    s = skip(s, 503_000) // skip rest of warm-up
    expect(locate(s, positionMs(s, 503_000)).block.kind).toBe('instruction')
    s = endEarly(s, 563_000, ISO)
    expect(s.status).toBe('ended-early')
    const sum = summarize(s, 0)
    expect(sum.practicedSec).toBe(120)
    expect(sum.blocks[0]?.skipped).toBe(true)
    expect(sum.blocks[0]?.practicedSec).toBe(60)
    expect(sum.roundsCompleted).toBe(0)
    // Idempotent: a second end does nothing.
    expect(endEarly(s, 999_999, ISO)).toBe(s)
  })

  it('skipping through every block is saved as ended early, not completed', () => {
    let s = start(createRun('skipper', first()), 0, 0, ISO)
    for (let i = 0; i < 20 && s.status === 'running'; i++) s = skip(s, 1_000 * (i + 1))
    expect(s.status).toBe('ended-early')
  })

  it('playing the whole timeline through is completed', () => {
    let s = start(createRun('full', first()), 0, 0, ISO)
    s = tick(s, 1_200_000 + 50, ISO)
    expect(s.status).toBe('completed')
    expect(summarize(s, 0).practicedSec).toBe(1200)
  })

  it('never awards unattended time after reload', () => {
    let s = start(createRun('r', first()), 0, 0, ISO)
    const saved = checkpoint(s, 100_000, ISO)
    // App closed for an hour; a new page load has a fresh monotonic clock.
    const restored = restore(JSON.parse(JSON.stringify(saved)))
    expect(restored.status).toBe('interrupted')
    expect(positionMs(restored, 3_600_000)).toBe(100_000)
    s = resume(restored, 5, 0)
    s = endEarly(s, 10_005, ISO)
    expect(summarize(s, 0).practicedSec).toBe(110)
  })

  it('extends only rest, and rapid double actions do not double-count', () => {
    let s = start(createRun('r', first()), 0, 0, ISO)
    expect(extendRest(s, 10_000, 30)).toBe(s) // warm-up cannot be extended this way
    s = tick(s, 601_000, ISO) // inside first rest (600–660 s)
    expect(locate(s, positionMs(s, 601_000)).block.kind).toBe('rest')
    s = extendRest(s, 601_000, 30)
    s = pause(s, 602_000)
    const again = pause(s, 602_001)
    expect(again).toBe(s)
    expect(s.pauses).toBe(1)
    s = resume(s, 700_000, 0)
    s = tick(s, 700_000 + 1_200_000, ISO)
    expect(s.status).toBe('completed')
    expect(summarize(s, 0).restSec).toBe(150)
    expect(start(s, 0, 0, ISO)).toBe(s) // cannot restart a finished run
  })

  it('pausing during the glove countdown returns to ready without consuming time', () => {
    let s = start(createRun('r', first()), 0, 30, ISO)
    s = pause(s, 10_000)
    expect(s.status).toBe('ready')
    expect(s.startedAt).toBeNull()
  })
})

/* ------------------------------------------------------------------ store */

let n = 0
const db = () => `fa-test-${n++}-${Date.now()}`

describe('storage', () => {
  beforeEach(async () => {
    await closeDb()
  })

  it('upgrades a v2 database without losing existing records', async () => {
    const name = db()
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open(name, 2)
      req.onupgradeneeded = () => {
        const d = req.result
        d.createObjectStore('settings', { keyPath: 'id' })
        d.createObjectStore('diary', { keyPath: 'id' }).createIndex('date', 'date')
        d.createObjectStore('workouts', { keyPath: 'id' }).createIndex('date', 'date')
      }
      req.onsuccess = () => {
        const tx = req.result.transaction(['diary', 'workouts'], 'readwrite')
        tx.objectStore('diary').put({ id: 'd1', date: '2026-12-30', name: 'חומוס', nutrients: { kcal: 250 } })
        tx.objectStore('workouts').put({ id: 'w1', date: '2026-12-30', name: 'רגליים' })
        tx.oncomplete = () => {
          req.result.close()
          resolve()
        }
        tx.onerror = () => reject(tx.error)
      }
      req.onerror = () => reject(req.error)
    })
    const upgraded = await openDb(name)
    expect(upgraded.version).toBe(3)
    expect(upgraded.objectStoreNames.contains('fightSessions')).toBe(true)
    const diary = await readAll<{ nutrients: { kcal: number } }>('diary', name)
    expect(diary).toHaveLength(1)
    expect(diary[0]?.nutrients.kcal).toBe(250)
    expect(await readAll('workouts', name)).toHaveLength(1)
  })

  it('backup carries the Fight Academy stores and an older backup leaves them alone', async () => {
    const { createBackup, restoreBackup } = await import('../db/backup')
    const src = db()
    await putRecord('diary', { id: 'd1', date: '2026-12-30', name: 'חומוס', nutrients: { kcal: 250 } }, src)
    await saveProfile({ ...createDefaultProfile(), setupDone: true }, src)
    const backup = await createBackup('1.2.0', src)
    expect(backup.stores.fightState?.length).toBe(1)
    expect(backup.stores.diary?.length).toBe(1)

    const dst = db()
    await restoreBackup(JSON.stringify(backup), dst)
    expect((await loadProfile(dst)).setupDone).toBe(true)
    expect(await readAll('diary', dst)).toHaveLength(1)

    // A 1.1.x backup has no fight stores: restoring it must not wipe fight data.
    const { fightState: _f, fightSessions: _s, ...older } = backup.stores
    await restoreBackup(JSON.stringify({ ...backup, dbVersion: 2, stores: older }), dst)
    expect((await loadProfile(dst)).setupDone).toBe(true)
  })

  it('first launch works with an empty account', async () => {
    const name = db()
    const p = await loadProfile(name)
    expect(p.setupDone).toBe(false)
    expect(await listSessions(name)).toEqual([])
    expect(await loadActiveRun(name)).toBeNull()
  })

  it('saves a session once even when saved twice, and advances the plan once', async () => {
    const name = db()
    await saveProfile(createDefaultProfile(), name)
    let s = start(createRun('session-1', first()), 0, 0, ISO)
    s = tick(s, 1_200_000, '2026-12-31T10:20:00.000Z')
    const record = buildRecord(s, 0, { effort: 3 }, 'Asia/Jerusalem')
    await saveSession(record, name)
    await saveSession({ ...record, selfChecks: [{ question: 'q', answer: 'yes' }] }, name)
    const all = await listSessions(name)
    expect(all).toHaveLength(1)
    expect(all[0]?.effort).toBe(3)
    expect(all[0]?.selfChecks).toHaveLength(1)
    const p = await loadProfile(name)
    expect(p.plan).toMatchObject({ week: 1, slot: 1 })
    expect(computeXp(all).xp).toBe(27)
  })

  it('allows only one active run', async () => {
    const name = db()
    const a = await beginRun('a', first(), name)
    const b = await beginRun('b', first(), name)
    expect(b.id).toBe(a.id)
    await saveActiveRun(checkpoint(start(a, 0, 0, ISO), 5000, ISO), name)
    const back = await loadActiveRun(name)
    expect(back?.status).toBe('interrupted')
    await putRecord('fightState', { id: 'active', run: { broken: true } }, name)
    expect(await loadActiveRun(name)).toBeNull() // malformed data is ignored, not crashed on
  })

  it('assigns local dates around midnight and Israeli DST changes', () => {
    // 23:30 UTC on 26 March 2026 is 01:30 in Jerusalem on 27 March (UTC+2, DST starts that night).
    expect(localDateKey(new Date('2026-03-26T22:30:00Z'), 'Asia/Jerusalem')).toBe('2026-03-27')
    expect(localDateKey(new Date('2026-03-26T21:59:00Z'), 'Asia/Jerusalem')).toBe('2026-03-26')
    // Summer time (UTC+3): 21:30 UTC is 00:30 next day.
    expect(localDateKey(new Date('2026-07-01T21:30:00Z'), 'Asia/Jerusalem')).toBe('2026-07-02')
    // After DST ends (25 October 2026), back to UTC+2.
    expect(localDateKey(new Date('2026-10-25T21:30:00Z'), 'Asia/Jerusalem')).toBe('2026-10-25')
  })
})
