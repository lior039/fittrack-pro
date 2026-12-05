import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  DB_VERSION,
  STORE_DEFINITIONS,
  closeDb,
  getSettings,
  openDb,
  putRecord,
  readAll,
  updateSettings,
} from './index'

let counter = 0
const freshDb = () => `fittrack-test-${counter++}-${Date.now()}`

beforeEach(async () => {
  await closeDb()
})

describe('database schema', () => {
  it('creates every store at the current version', async () => {
    const db = await openDb(freshDb())
    expect(db.version).toBe(DB_VERSION)
    for (const definition of STORE_DEFINITIONS) {
      expect(db.objectStoreNames.contains(definition.name)).toBe(true)
    }
  })

  it('persists generic records', async () => {
    const name = freshDb()
    await putRecord('weights', { id: '2026-06-10', date: '2026-06-10', kg: 78.4 }, name)
    const weights = await readAll<{ kg: number }>('weights', name)
    expect(weights).toHaveLength(1)
    expect(weights[0]?.kg).toBe(78.4)
  })
})

describe('settings', () => {
  it('starts with Hebrew, dark theme and a 2000 kcal goal', async () => {
    const settings = await getSettings(freshDb())
    expect(settings.language).toBe('he')
    expect(settings.theme).toBe('dark')
    expect(settings.goals.calories).toBe(2000)
    expect(settings.goals.protein).toBeNull()
  })

  it('reuses the stored settings record on later reads', async () => {
    const name = freshDb()
    const first = await getSettings(name)
    const second = await getSettings(name)
    expect(second.createdAt).toBe(first.createdAt)
  })

  it('updates language, theme and calorie goal without losing other fields', async () => {
    const name = freshDb()
    const created = await getSettings(name)
    const updated = await updateSettings(
      { language: 'en', theme: 'light', goals: { calories: 2400 } },
      name,
    )

    expect(updated.language).toBe('en')
    expect(updated.theme).toBe('light')
    expect(updated.goals.calories).toBe(2400)
    expect(updated.createdAt).toBe(created.createdAt)
    expect(updated.id).toBe('app')

    const reloaded = await getSettings(name)
    expect(reloaded.goals.calories).toBe(2400)
    expect(reloaded.language).toBe('en')
  })

  it('clamps out-of-range calorie goals', async () => {
    const name = freshDb()
    const low = await updateSettings({ goals: { calories: 50 } }, name)
    expect(low.goals.calories).toBe(800)
    const high = await updateSettings({ goals: { calories: 99000 } }, name)
    expect(high.goals.calories).toBe(20000)
  })
})
