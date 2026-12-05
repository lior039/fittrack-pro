import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { closeDb, countRecords, getSettings, putRecord, readAll } from './index'
import {
  clearActiveWorkout,
  createWorkout,
  exerciseFromLibrary,
  finishActiveWorkout,
  getActiveWorkout,
  listWorkouts,
  saveWorkout,
  setActiveWorkout,
} from './workouts'
import {
  deleteDiaryEntry,
  ensureFoodLibrary,
  listDiary,
  listFoods,
  saveDiaryEntry,
  saveFood,
  toggleFoodFavorite,
} from './nutrition'
import { addActivity, listSteps, listWeights, setSteps, setWeight } from './body'
import { backupToJson, parseBackup, restoreBackup, BackupError } from './backup'
import { entryFromFood, isDuplicateEntry, quickEntry } from '../lib/nutrition'
import { BUILTIN_FOODS } from '../data/foods'
import type { ActiveWorkoutState, DiaryEntry, FoodRecord } from './types'

let counter = 0
const freshDb = () => `fittrack-repos-${counter++}-${Date.now()}`

beforeEach(async () => {
  await closeDb()
})

describe('workout repository', () => {
  it('stores and lists workouts newest first', async () => {
    const name = freshDb()
    const first = createWorkout({ name: 'A', date: '2026-06-01' })
    const second = createWorkout({ name: 'B', date: '2026-06-05' })
    await saveWorkout(first, name)
    await saveWorkout(second, name)
    const list = await listWorkouts(name)
    expect(list.map((workout) => workout.name)).toEqual(['B', 'A'])
  })

  it('persists an active session and clears it on finish', async () => {
    const name = freshDb()
    const workout = createWorkout({ name: 'Session', exercises: [exerciseFromLibrary('push-up', 'עליות', 'Push-up', 'bodyweight', 2)] })
    const state: ActiveWorkoutState = {
      id: 'current',
      workout,
      startedAtMs: Date.now() - 60_000,
      pausedAtMs: null,
      pausedTotalMs: 0,
      updatedAt: new Date().toISOString(),
    }
    await setActiveWorkout(state, name)
    const loaded = await getActiveWorkout(name)
    expect(loaded?.workout.name).toBe('Session')
    expect(loaded?.workout.exercises[0]?.sets).toHaveLength(2)

    const finished = await finishActiveWorkout(state, name)
    expect(finished.completed).toBe(true)
    expect(finished.endedAt).not.toBeNull()
    expect(await getActiveWorkout(name)).toBeNull()
    expect(await listWorkouts(name)).toHaveLength(1)

    await clearActiveWorkout(name)
    expect(await getActiveWorkout(name)).toBeNull()
  })
})

describe('nutrition repository', () => {
  it('seeds the built-in food library once', async () => {
    const name = freshDb()
    await ensureFoodLibrary(name)
    const first = await countRecords('foods', name)
    await ensureFoodLibrary(name)
    const second = await countRecords('foods', name)
    expect(first).toBe(BUILTIN_FOODS.length)
    expect(second).toBe(first)
  })

  it('keeps custom foods and toggles favorites', async () => {
    const name = freshDb()
    const now = new Date().toISOString()
    const custom: FoodRecord = {
      id: 'custom-1',
      name: 'מאכל אישי',
      nameEn: 'Custom',
      aliases: [],
      per100: { kcal: 100, protein: 5, carbs: 10, fat: 2, fiber: null, sugar: null, sodium: null },
      servings: [],
      category: 'mixed',
      source: 'test',
      verified: false,
      barcode: null,
      kind: 'custom',
      favorite: false,
      createdAt: now,
      updatedAt: now,
    }
    await saveFood(custom, name)
    await toggleFoodFavorite(custom, name)
    const foods = await listFoods(name)
    const stored = foods.find((food) => food.id === 'custom-1')
    expect(stored?.favorite).toBe(true)
    expect(foods).toHaveLength(BUILTIN_FOODS.length + 1)
  })

  it('lists, filters and deletes diary entries by date', async () => {
    const name = freshDb()
    const food = BUILTIN_FOODS[0]!
    const today = entryFromFood(food, 150, 'lunch', '2026-06-10')
    const other = entryFromFood(food, 100, 'dinner', '2026-06-11')
    await saveDiaryEntry(today, name)
    await saveDiaryEntry(other, name)
    expect((await listDiary('2026-06-10', name)).map((entry) => entry.meal)).toEqual(['lunch'])
    await deleteDiaryEntry(today.id, name)
    expect(await listDiary('2026-06-10', name)).toHaveLength(0)
  })

  it('never reports two identical diary entries as different', () => {
    const food = BUILTIN_FOODS[0]!
    const first = entryFromFood(food, 150, 'lunch', '2026-06-10')
    const duplicate: DiaryEntry = { ...first, id: 'another' }
    expect(isDuplicateEntry(duplicate, [first])).toBe(true)
  })
})

describe('body repository', () => {
  it('keeps one weight per day and one step count per day', async () => {
    const name = freshDb()
    await setWeight('2026-06-10', 80.4, name)
    await setWeight('2026-06-10', 79.8, name)
    const weights = await listWeights(name)
    expect(weights).toHaveLength(1)
    expect(weights[0]?.kg).toBe(79.8)

    await setSteps('2026-06-10', 5400, name)
    await setSteps('2026-06-10', 6100, name)
    const steps = await listSteps(name)
    expect(steps).toHaveLength(1)
    expect(steps[0]?.steps).toBe(6100)
  })

  it('adds activity records', async () => {
    const name = freshDb()
    await addActivity(
      {
        date: '2026-06-10',
        type: 'walking',
        customName: '',
        minutes: 30,
        intensity: 'light',
        distanceKm: null,
        notes: '',
        kcalEstimate: null,
      },
      name,
    )
    const activity = await readAll('activity', name)
    expect(activity).toHaveLength(1)
  })
})

describe('backup and restore', () => {
  it('round-trips records through a validated backup', async () => {
    const source = freshDb()
    await putRecord('weights', { id: '2026-06-10', date: '2026-06-10', kg: 77.7 }, source)
    await putRecord('settings', { id: 'app', language: 'en' }, source)
    const json = await backupToJson(source)
    const parsed = parseBackup(json)
    expect(parsed.format).toBe('fittrack-pro-backup')
    expect(parsed.stores.weights).toHaveLength(1)

    const target = freshDb()
    const restored = await restoreBackup(json, target)
    expect(restored).toBeGreaterThan(0)
    const weights = await readAll<{ kg: number }>('weights', target)
    expect(weights[0]?.kg).toBe(77.7)
    const settings = await getSettings(target)
    expect(settings.language).toBe('en')
  })

  it('rejects files that are not backups', () => {
    expect(() => parseBackup('not json')).toThrow(BackupError)
    expect(() => parseBackup('{"format":"other"}')).toThrow(BackupError)
    expect(() => parseBackup('{"format":"fittrack-pro-backup","version":99,"stores":{}}')).toThrow(
      BackupError,
    )
  })
})

describe('diary totals integration', () => {
  it('keeps quick entries out of the food library', async () => {
    const name = freshDb()
    const entry = quickEntry({ kcal: 300, protein: null, carbs: null, fat: null }, 'snacks', '2026-06-10', 'ביניים')
    await saveDiaryEntry(entry, name)
    const foods = await listFoods(name)
    expect(foods.find((food) => food.name === 'ביניים')).toBeUndefined()
  })
})
