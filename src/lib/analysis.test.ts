import { describe, expect, it } from 'vitest'
import {
  computePersonalRecords,
  estimate1RM,
  exerciseHistory,
  previousPerformance,
  rollingAverageSeries,
  stepsSummary,
  weeklySetsByMuscle,
  weightTrend,
  workoutTotals,
} from './analysis'
import { addDays, toDayKey } from './format'
import type { WorkoutRecord, WorkoutSet } from '../db/types'

const set = (weightKg: number | null, reps: number | null, completed = true): WorkoutSet => ({
  id: `s-${weightKg}-${reps}-${Math.random()}`,
  type: 'normal',
  weightKg,
  addedKg: null,
  reps,
  durationSec: null,
  distanceKm: null,
  rpe: null,
  rir: null,
  completed,
})

function workout(
  id: string,
  date: string,
  exerciseId: string,
  sets: WorkoutSet[],
  mode: 'weight' | 'bodyweight' = 'weight',
): WorkoutRecord {
  return {
    id,
    date,
    name: 'Test',
    notes: '',
    exercises: [
      {
        id: `${id}-ex`,
        exerciseId,
        name: 'Bench',
        nameEn: 'Bench',
        mode,
        sets,
        notes: '',
        supersetGroup: null,
        restSec: null,
      },
    ],
    startedAt: `${date}T10:00:00.000Z`,
    endedAt: `${date}T11:00:00.000Z`,
    completed: true,
    routineId: null,
    durationSec: 3600,
    bodyweightKg: null,
    createdAt: `${date}T10:00:00.000Z`,
    updatedAt: `${date}T11:00:00.000Z`,
  }
}

describe('workout maths', () => {
  it('counts only completed sets toward volume', () => {
    const record = workout('w1', '2026-06-01', 'bb-bench-press', [
      set(100, 5),
      set(100, 5),
      set(120, 3, false),
    ])
    const totals = workoutTotals(record)
    expect(totals.completedSets).toBe(2)
    expect(totals.externalVolume).toBe(1000)
    expect(totals.reps).toBe(10)
  })

  it('does not count bodyweight reps as external volume', () => {
    const record = workout('w2', '2026-06-02', 'push-up', [set(null, 20)], 'bodyweight')
    const totals = workoutTotals(record)
    expect(totals.externalVolume).toBe(0)
    expect(totals.bodyweightReps).toBe(20)
  })

  it('estimates 1RM only in a trustworthy rep range', () => {
    expect(estimate1RM(100, 5)).toBe(116.7)
    expect(estimate1RM(100, 15)).toBeNull()
    expect(estimate1RM(null, 5)).toBeNull()
    expect(estimate1RM(0, 5)).toBeNull()
  })

  it('tracks exercise history in date order', () => {
    const workouts = [
      workout('w3', '2026-06-08', 'bb-bench-press', [set(90, 8)]),
      workout('w1', '2026-06-01', 'bb-bench-press', [set(80, 8)]),
    ]
    const history = exerciseHistory(workouts, 'bb-bench-press')
    expect(history.map((entry) => entry.date)).toEqual(['2026-06-01', '2026-06-08'])
    expect(history[1]?.oneRepMax).toBeCloseTo(114, 0)
  })

  it('finds the previous performance excluding the current workout', () => {
    const workouts = [
      workout('w1', '2026-06-01', 'bb-bench-press', [set(80, 8)]),
      workout('w2', '2026-06-08', 'bb-bench-press', [set(90, 8)]),
    ]
    expect(previousPerformance(workouts, 'bb-bench-press', 'w2')?.bestWeightKg).toBe(80)
    expect(previousPerformance(workouts, 'bb-bench-press')?.bestWeightKg).toBe(90)
    expect(previousPerformance([], 'bb-bench-press')).toBeNull()
  })

  it('records personal bests per exercise', () => {
    const workouts = [
      workout('w1', '2026-06-01', 'bb-bench-press', [set(80, 8), set(85, 5)]),
      workout('w2', '2026-06-08', 'bb-bench-press', [set(90, 5)]),
      workout('w3', '2026-06-09', 'pull-up', [set(null, 12)], 'bodyweight'),
    ]
    const records = computePersonalRecords(workouts)
    const bench = records.find((record) => record.exerciseId === 'bb-bench-press')
    expect(bench?.heaviestKg).toBe(90)
    expect(bench?.heaviestReps).toBe(5)
    expect(bench?.sessions).toBe(2)
    const pullUp = records.find((record) => record.exerciseId === 'pull-up')
    expect(pullUp?.mostReps).toBe(12)
    expect(pullUp?.heaviestKg).toBeNull()
  })

  it('counts working sets per muscle inside the range', () => {
    const workouts = [
      workout('w1', '2026-06-08', 'bb-bench-press', [set(80, 8), set(80, 8)]),
      workout('w2', '2026-05-01', 'bb-bench-press', [set(80, 8)]),
    ]
    const counts = weeklySetsByMuscle(
      workouts,
      (id) => (id === 'bb-bench-press' ? ['chest', 'triceps'] : []),
      '2026-06-01',
      '2026-06-10',
    )
    expect(counts).toEqual([
      { muscle: 'chest', sets: 2 },
      { muscle: 'triceps', sets: 2 },
    ])
  })
})

describe('weight trend', () => {
  it('builds a trailing average without inventing missing days', () => {
    const series = rollingAverageSeries(
      [
        { date: '2026-06-01', kg: 80 },
        { date: '2026-06-03', kg: 82 },
      ],
      7,
    )
    expect(series[0]?.average).toBe(80)
    expect(series[1]?.average).toBe(81)
  })

  it('reports a 7-day change from real measurements only', () => {
    const today = new Date(2026, 5, 14)
    const weights = [
      { id: 'a', date: toDayKey(addDays(today, -10)), kg: 82 },
      { id: 'b', date: toDayKey(addDays(today, -3)), kg: 80 },
      { id: 'c', date: toDayKey(today), kg: 79 },
    ]
    const trend = weightTrend(weights, today)
    expect(trend.latest?.kg).toBe(79)
    expect(trend.change7).toBeCloseTo(-2.5, 1)
    expect(trend.change30).toBeNull()
  })

  it('returns empty values with no data', () => {
    const trend = weightTrend([], new Date(2026, 5, 14))
    expect(trend.latest).toBeNull()
    expect(trend.latestAverage).toBeNull()
    expect(trend.points).toEqual([])
  })
})

describe('step summary', () => {
  it('sums the current week starting Sunday', () => {
    const today = new Date(2026, 5, 10) // Wednesday
    const summary = stepsSummary(
      [
        { id: '1', date: toDayKey(addDays(today, -3)), steps: 5000 },
        { id: '2', date: toDayKey(addDays(today, -1)), steps: 7000 },
        { id: '3', date: toDayKey(today), steps: 9000 },
      ],
      today,
    )
    expect(summary.today).toBe(9000)
    expect(summary.week).toBe(21000)
    expect(summary.weekAverage).toBe(7000)
    expect(summary.recordedDays).toBe(3)
    expect(summary.best?.steps).toBe(9000)
  })

  it('returns zero today when nothing is recorded', () => {
    const summary = stepsSummary([], new Date(2026, 5, 10))
    expect(summary.today).toBe(0)
    expect(summary.weekAverage).toBeNull()
  })
})
