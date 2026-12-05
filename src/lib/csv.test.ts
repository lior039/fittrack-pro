import { describe, expect, it } from 'vitest'
import { buildCsv, csvCell, csvFileName, csvSummary, toCsv } from './csv'
import type { DiaryEntry, WorkoutRecord } from '../db/types'

const workout: WorkoutRecord = {
  id: 'w1',
  date: '2026-12-04',
  name: 'Push, "heavy"',
  notes: 'line one\nline two',
  exercises: [
    {
      id: 'we1',
      exerciseId: 'bb-bench-press',
      name: 'לחיצת חזה',
      nameEn: 'Bench press',
      mode: 'weight',
      notes: '',
      supersetGroup: null,
      restSec: 90,
      sets: [
        { id: 's1', type: 'normal', weightKg: 80, addedKg: null, reps: 5, durationSec: null, distanceKm: null, rpe: null, rir: null, completed: true },
        { id: 's2', type: 'normal', weightKg: 80, addedKg: null, reps: 5, durationSec: null, distanceKm: null, rpe: null, rir: null, completed: false },
      ],
    },
  ],
  startedAt: '2026-12-04T10:00:00.000Z',
  endedAt: '2026-12-04T11:00:00.000Z',
  completed: true,
  routineId: null,
  durationSec: 3600,
  bodyweightKg: null,
  createdAt: '2026-12-04T10:00:00.000Z',
  updatedAt: '2026-12-04T11:00:00.000Z',
}

const entry: DiaryEntry = {
  id: 'd1',
  date: '2026-12-04',
  meal: 'lunch',
  foodId: null,
  name: 'אורז',
  nameEn: 'Rice',
  grams: 200,
  nutrients: { kcal: 260, protein: 5.4, carbs: 56.4, fat: 0.6, fiber: null, sugar: null, sodium: null },
  quantityNote: '',
  estimated: false,
  source: 'quick',
  createdAt: '2026-12-04T12:00:00.000Z',
}

describe('csv export', () => {
  it('escapes separators, quotes and newlines', () => {
    expect(csvCell('plain')).toBe('plain')
    expect(csvCell('a,b')).toBe('"a,b"')
    expect(csvCell('say "hi"')).toBe('"say ""hi"""')
    expect(csvCell(null)).toBe('')
    expect(toCsv([['a', 1], ['b', 2]])).toBe('a,1\r\nb,2')
  })

  it('writes one section per record type with real rows only', () => {
    const csv = buildCsv({ workouts: [workout], diary: [entry], weights: [], steps: [] })
    expect(csv).toContain('Workouts')
    expect(csv).toContain('Nutrition diary')
    expect(csv).toContain('"Push, ""heavy"""')
    expect(csv).toContain('"line one\nline two"')
    expect(csv).toContain('Body weight')
    expect(csv).toContain('Steps')
    // The header rows are present even when a section has no records.
    expect(csv.split('Body weight')[1]?.trim().startsWith('date,kg')).toBe(true)
  })

  it('summarises counts and calories', () => {
    const summary = csvSummary({ workouts: [workout], diary: [entry], weights: [], steps: [] })
    expect(summary.workouts).toBe(1)
    expect(summary.diaryEntries).toBe(1)
    expect(summary.totalCalories).toBe(260)
  })

  it('names the file by local date', () => {
    expect(csvFileName(new Date(2026, 11, 4))).toBe('fittrack-export-2026-12-04.csv')
  })
})
