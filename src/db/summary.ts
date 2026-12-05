import { addDays, startOfWeek, toDayKey } from '../lib/format'
import { readAll } from './index'
import type {
  BoxingSessionRecord,
  DiaryEntry,
  StepRecord,
  WeightRecord,
  WorkoutRecord,
} from './types'

export interface DashboardSummary {
  workoutsThisWeek: number
  workoutDaysThisWeek: string[]
  caloriesToday: number
  stepsToday: number
  latestWeight: { kg: number; date: string } | null
  streak: number
}

function uniqueDayKeys(records: { date?: string }[]): Set<string> {
  const keys = new Set<string>()
  for (const record of records) {
    if (typeof record.date === 'string' && record.date) keys.add(record.date)
  }
  return keys
}

/** Consecutive workout days ending today (or yesterday if today is still empty). */
export function computeStreak(days: Set<string>, today = new Date()): number {
  let cursor = today
  if (!days.has(toDayKey(cursor))) cursor = addDays(cursor, -1)

  let streak = 0
  while (days.has(toDayKey(cursor))) {
    streak += 1
    cursor = addDays(cursor, -1)
  }
  return streak
}

export async function getDashboardSummary(
  today = new Date(),
  dbName?: string,
): Promise<DashboardSummary> {
  const [workouts, boxing, diary, steps, weights] = await Promise.all([
    readAll<WorkoutRecord>('workouts', dbName),
    readAll<BoxingSessionRecord>('boxingSessions', dbName),
    readAll<DiaryEntry>('diary', dbName),
    readAll<StepRecord>('steps', dbName),
    readAll<WeightRecord>('weights', dbName),
  ])

  const todayKey = toDayKey(today)
  const weekStart = startOfWeek(today)
  const weekStartKey = toDayKey(weekStart)
  const weekDays = Array.from({ length: 7 }, (_, index) => toDayKey(addDays(weekStart, index)))

  const workoutDays = uniqueDayKeys([...workouts, ...boxing])
  const workoutDaysThisWeek = weekDays.filter((day) => workoutDays.has(day))

  // v2 entries store nutrients; Stage 1 entries used a flat `calories` field.
  const caloriesToday = diary
    .filter((entry) => entry.date === todayKey)
    .reduce(
      (total, entry) =>
        total + (Number(entry.nutrients?.kcal ?? entry.calories) || 0),
      0,
    )

  const stepsToday = steps
    .filter((entry) => entry.date === todayKey)
    .reduce((total, entry) => total + (Number(entry.steps) || 0), 0)

  const sortedWeights = [...weights].sort((a, b) => a.date.localeCompare(b.date))
  const lastWeight = sortedWeights.at(-1)

  return {
    workoutsThisWeek: [...workouts, ...boxing].filter(
      (session) => session.date >= weekStartKey && session.date <= todayKey,
    ).length,
    workoutDaysThisWeek,
    caloriesToday,
    stepsToday,
    latestWeight: lastWeight ? { kg: lastWeight.kg, date: lastWeight.date } : null,
    streak: computeStreak(workoutDays, today),
  }
}
