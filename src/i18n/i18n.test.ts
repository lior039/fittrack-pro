import { describe, expect, it } from 'vitest'
import { en } from './en'
import { he } from './he'

function collectKeys(value: unknown, prefix = ''): string[] {
  if (Array.isArray(value)) return [`${prefix}[${value.length}]`]
  if (value && typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>)
      .flatMap(([key, child]) => collectKeys(child, prefix ? `${prefix}.${key}` : key))
      .sort()
  }
  return [prefix]
}

function collectStrings(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  if (Array.isArray(value)) return value.flatMap(collectStrings)
  if (value && typeof value === 'object') {
    return Object.values(value as Record<string, unknown>).flatMap(collectStrings)
  }
  return []
}

describe('localization', () => {
  it('has identical key structure in Hebrew and English', () => {
    expect(collectKeys(en)).toEqual(collectKeys(he))
  })

  it('has no empty strings in either dictionary', () => {
    for (const dictionary of [he, en]) {
      for (const text of collectStrings(dictionary)) {
        expect(text.trim().length).toBeGreaterThan(0)
      }
    }
  })

  it('keeps the required bottom navigation tabs', () => {
    expect(Object.keys(he.nav).sort()).toEqual(
      ['home', 'nutrition', 'progress', 'settings', 'workouts'].sort(),
    )
    expect(Object.keys(en.nav).sort()).toEqual(Object.keys(he.nav).sort())
  })
})
