import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { closeDb } from './index'
import {
  deletePlannerEntry,
  listPlanner,
  listPlannerRange,
  savePlannerEntry,
  scheduleDay,
} from './planner'
import { listRecovery, recoveryForDate, saveRecovery } from './recovery'
import type { PlannerEntry } from './types'

let counter = 0
const freshDb = () => `fittrack-plan-${counter++}-${Date.now()}`

beforeEach(async () => {
  await closeDb()
})

describe('planner repository', () => {
  it('stores entries sorted by date and filters a range', async () => {
    const name = freshDb()
    const entry: PlannerEntry = {
      id: 'p1',
      date: '2026-12-06',
      routineId: null,
      title: 'Push',
      createdAt: '2026-12-01T00:00:00.000Z',
    }
    await savePlannerEntry(entry, name)
    await savePlannerEntry({ ...entry, id: 'p2', date: '2026-12-02', title: 'Pull' }, name)
    const all = await listPlanner(name)
    expect(all.map((item) => item.date)).toEqual(['2026-12-02', '2026-12-06'])
    expect((await listPlannerRange('2026-12-05', '2026-12-08', name)).map((item) => item.id)).toEqual([
      'p1',
    ])
    await deletePlannerEntry('p1', name)
    expect(await listPlanner(name)).toHaveLength(1)
  })

  it('keeps a single schedule per day', async () => {
    const name = freshDb()
    await scheduleDay('2026-12-07', 'routine-a', 'Legs', name)
    await scheduleDay('2026-12-07', 'routine-b', 'Upper', name)
    const entries = await listPlannerRange('2026-12-07', '2026-12-07', name)
    expect(entries).toHaveLength(1)
    expect(entries[0]?.title).toBe('Upper')
  })
})

describe('recovery repository', () => {
  it('upserts one record per day and keeps history', async () => {
    const name = freshDb()
    await saveRecovery({ date: '2026-12-04', sleepHours: 6, energy: 3, soreness: 2, stress: 2, restDay: false, waterMl: 1500 }, name)
    const updated = await saveRecovery(
      { date: '2026-12-04', sleepHours: 8, energy: 4, soreness: 1, stress: 1, restDay: true, waterMl: 2000 },
      name,
    )
    await saveRecovery({ date: '2026-12-03', sleepHours: 7, energy: 3, soreness: 3, stress: 3, restDay: false, waterMl: null }, name)

    const all = await listRecovery(name)
    expect(all).toHaveLength(2)
    expect(all[0]?.date).toBe('2026-12-04')
    const today = await recoveryForDate('2026-12-04', name)
    expect(today?.id).toBe(updated.id)
    expect(today?.sleepHours).toBe(8)
    expect(today?.restDay).toBe(true)
  })
})
