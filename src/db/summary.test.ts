import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { closeDb, putRecord } from './index'
import { computeStreak, getDashboardSummary } from './summary'
import { addDays, startOfWeek, toDayKey } from '../lib/format'

let counter = 0
const freshDb = () => `fittrack-summary-${counter++}-${Date.now()}`

beforeEach(async () => {
  await closeDb()
})

describe('dashboard summary', () => {
  it('returns zeros and no weight for an empty database', async () => {
    const summary = await getDashboardSummary(new Date(2026, 5, 10), freshDb())
    expect(summary.workoutsThisWeek).toBe(0)
    expect(summary.workoutDaysThisWeek).toHaveLength(0)
    expect(summary.caloriesToday).toBe(0)
    expect(summary.stepsToday).toBe(0)
    expect(summary.latestWeight).toBeNull()
    expect(summary.streak).toBe(0)
  })

  it('aggregates only real records from IndexedDB', async () => {
    const name = freshDb()
    const today = new Date(2026, 5, 10) // Wednesday, week starts Sunday June 7
    const day = (offset: number) => toDayKey(addDays(today, offset))

    await putRecord('workouts', { id: 'w1', date: day(0) }, name)
    await putRecord('workouts', { id: 'w2', date: day(-1) }, name)
    await putRecord('workouts', { id: 'w3', date: day(-3) }, name)
    await putRecord('workouts', { id: 'old', date: day(-30) }, name)

    await putRecord('diary', { id: 'd1', date: day(0), calories: 500 }, name)
    await putRecord('diary', { id: 'd2', date: day(0), calories: 250 }, name)
    await putRecord('diary', { id: 'd3', date: day(-1), calories: 900 }, name)
    await putRecord('steps', { id: day(0), date: day(0), steps: 4200 }, name)
    await putRecord('weights', { id: 'p1', date: day(-5), kg: 80.2 }, name)
    await putRecord('weights', { id: 'p2', date: day(-2), kg: 79.6 }, name)

    const summary = await getDashboardSummary(today, name)
    expect(summary.workoutsThisWeek).toBe(3)
    expect(summary.workoutDaysThisWeek).toEqual([day(-3), day(-1), day(0)])
    expect(summary.caloriesToday).toBe(750)
    expect(summary.stepsToday).toBe(4200)
    expect(summary.latestWeight).toEqual({ kg: 79.6, date: day(-2) })
    expect(summary.streak).toBe(2)
  })

  it('counts boxing sessions toward weekly consistency', async () => {
    const name = freshDb()
    const today = new Date(2026, 5, 10)
    const key = toDayKey(startOfWeek(today))
    await putRecord('boxingSessions', { id: 'b1', date: key, rounds: 8 }, name)
    const summary = await getDashboardSummary(today, name)
    expect(summary.workoutDaysThisWeek).toContain(key)
  })
})

describe('computeStreak', () => {
  const today = new Date(2026, 5, 10)

  it('returns 0 without workout days', () => {
    expect(computeStreak(new Set(), today)).toBe(0)
  })

  it('accepts a streak that ends yesterday', () => {
    const days = new Set([toDayKey(addDays(today, -1)), toDayKey(addDays(today, -2))])
    expect(computeStreak(days, today)).toBe(2)
  })

  it('stops at the first gap', () => {
    const days = new Set([
      toDayKey(today),
      toDayKey(addDays(today, -2)),
      toDayKey(addDays(today, -3)),
    ])
    expect(computeStreak(days, today)).toBe(1)
  })
})
