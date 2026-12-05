import { describe, expect, it } from 'vitest'
import { addDays, startOfWeek, timeOfDay, toDayKey } from './format'

describe('date helpers', () => {
  it('formats day keys with zero padding', () => {
    expect(toDayKey(new Date(2026, 0, 5))).toBe('2026-01-05')
    expect(toDayKey(new Date(2026, 11, 31))).toBe('2026-12-31')
  })

  it('starts the week on Sunday', () => {
    const wednesday = new Date(2026, 5, 10)
    const start = startOfWeek(wednesday)
    expect(start.getDay()).toBe(0)
    expect(toDayKey(start)).toBe('2026-06-07')
  })

  it('moves across month boundaries', () => {
    expect(toDayKey(addDays(new Date(2026, 0, 31), 1))).toBe('2026-02-01')
    expect(toDayKey(addDays(new Date(2026, 2, 1), -1))).toBe('2026-02-28')
  })

  it('maps hours to time of day', () => {
    expect(timeOfDay(new Date(2026, 0, 1, 7))).toBe('morning')
    expect(timeOfDay(new Date(2026, 0, 1, 13))).toBe('afternoon')
    expect(timeOfDay(new Date(2026, 0, 1, 19))).toBe('evening')
    expect(timeOfDay(new Date(2026, 0, 1, 2))).toBe('night')
  })
})
