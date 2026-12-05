import type { DayKey } from '../db/types'

export function toDayKey(date: Date): DayKey {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function todayKey(now = new Date()): DayKey {
  return toDayKey(now)
}

export function fromDayKey(key: DayKey): Date {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year, (month ?? 1) - 1, day ?? 1)
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

export function addMonths(date: Date, months: number): Date {
  const next = new Date(date)
  next.setDate(1)
  next.setMonth(next.getMonth() + months)
  return next
}

/** Sunday-based week start, which matches the Israeli week. */
export function startOfWeek(date: Date): Date {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  start.setDate(start.getDate() - start.getDay())
  return start
}

export function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1)
}

export function endOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0)
}

export function daysBetween(a: DayKey, b: DayKey): number {
  const diff = fromDayKey(b).getTime() - fromDayKey(a).getTime()
  return Math.round(diff / 86_400_000)
}

/** Six-week grid (Sunday first) covering the month of `date`. */
export function monthGrid(date: Date): DayKey[][] {
  const first = startOfWeek(startOfMonth(date))
  const weeks: DayKey[][] = []
  for (let week = 0; week < 6; week += 1) {
    const days: DayKey[] = []
    for (let day = 0; day < 7; day += 1) {
      days.push(toDayKey(addDays(first, week * 7 + day)))
    }
    weeks.push(days)
  }
  return weeks
}

export function formatNumber(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value)
}

export function formatDecimal(value: number, locale: string, digits = 1): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  }).format(value)
}

export function formatLongDate(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date)
}

export function formatShortDate(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(date)
}

export function formatMonth(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(date)
}

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds))
  const hours = Math.floor(safe / 3600)
  const minutes = Math.floor((safe % 3600) / 60)
  const seconds = safe % 60
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  }
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

export function formatDurationShort(totalSeconds: number, locale: string): string {
  const safe = Math.max(0, Math.round(totalSeconds))
  const hours = Math.floor(safe / 3600)
  const minutes = Math.round((safe % 3600) / 60)
  const number = new Intl.NumberFormat(locale)
  if (hours > 0) return `${number.format(hours)}h ${number.format(minutes)}m`
  return `${number.format(minutes)}m`
}

/** Parses a numeric input, rejecting empty, negative and non-finite values. */
export function parseNumberInput(value: string, options: { min?: number; max?: number } = {}): number | null {
  const normalized = value.replace(',', '.').trim()
  if (!normalized) return null
  const parsed = Number(normalized)
  if (!Number.isFinite(parsed)) return null
  if (options.min !== undefined && parsed < options.min) return null
  if (options.max !== undefined && parsed > options.max) return null
  return parsed
}

export function roundTo(value: number, digits = 1): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

export function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0)
}

export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night'

export function timeOfDay(date = new Date()): TimeOfDay {
  const hour = date.getHours()
  if (hour >= 5 && hour < 12) return 'morning'
  if (hour >= 12 && hour < 17) return 'afternoon'
  if (hour >= 17 && hour < 22) return 'evening'
  return 'night'
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/* ------------------------------------------------------------------ units */

export const LB_PER_KG = 2.2046226218
export const IN_PER_CM = 0.3937007874

export function kgToLb(kg: number): number {
  return kg * LB_PER_KG
}

export function lbToKg(lb: number): number {
  return lb / LB_PER_KG
}

export function cmToIn(cm: number): number {
  return cm * IN_PER_CM
}

export function inToCm(inches: number): number {
  return inches / IN_PER_CM
}

export function displayWeight(kg: number, units: 'metric' | 'imperial', digits = 1): number {
  return roundTo(units === 'imperial' ? kgToLb(kg) : kg, digits)
}

export function toKg(value: number, units: 'metric' | 'imperial'): number {
  return roundTo(units === 'imperial' ? lbToKg(value) : value, 2)
}

export function displayLength(cm: number, units: 'metric' | 'imperial', digits = 1): number {
  return roundTo(units === 'imperial' ? cmToIn(cm) : cm, digits)
}

export function toCm(value: number, units: 'metric' | 'imperial'): number {
  return roundTo(units === 'imperial' ? inToCm(value) : value, 1)
}

/** Ages are only derived when a birth year is actually stored. */
export function ageFromBirthYear(birthYear: number | null, now = new Date()): number | null {
  if (!birthYear) return null
  return Math.max(0, now.getFullYear() - birthYear)
}
