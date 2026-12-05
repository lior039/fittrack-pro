import type {
  DiaryEntry,
  LoadMode,
  StepRecord,
  WeightRecord,
  WorkoutExercise,
  WorkoutRecord,
  WorkoutSet,
} from '../db/types'
import { addDays, fromDayKey, roundTo, toDayKey } from './format'

/* --------------------------------------------------------------- set maths */

export interface SetMetrics {
  externalVolume: number
  bodyweightReps: number
  assistedReps: number
  reps: number
  distanceKm: number
  seconds: number
}

export function isCompletedSet(set: WorkoutSet): boolean {
  return set.completed === true
}

export function setMetrics(set: WorkoutSet, mode: LoadMode): SetMetrics {
  const reps = set.reps ?? 0
  const weight = set.weightKg ?? 0
  const metrics: SetMetrics = {
    externalVolume: 0,
    bodyweightReps: 0,
    assistedReps: 0,
    reps: 0,
    distanceKm: 0,
    seconds: 0,
  }
  if (!set.completed) return metrics

  metrics.reps = reps
  metrics.distanceKm = set.distanceKm ?? 0
  metrics.seconds = set.durationSec ?? 0

  if (mode === 'weight') metrics.externalVolume = weight * reps
  if (mode === 'weightedBodyweight') {
    metrics.externalVolume = (set.addedKg ?? 0) * reps
    metrics.bodyweightReps = reps
  }
  if (mode === 'bodyweight') metrics.bodyweightReps = reps
  if (mode === 'assisted') metrics.assistedReps = reps

  return {
    ...metrics,
    externalVolume: roundTo(metrics.externalVolume, 1),
  }
}

export function workoutTotals(workout: WorkoutRecord) {
  let externalVolume = 0
  let completedSets = 0
  let reps = 0
  let bodyweightReps = 0
  let assistedReps = 0
  let distanceKm = 0
  let seconds = 0

  for (const exercise of workout.exercises) {
    for (const set of exercise.sets) {
      if (!set.completed) continue
      completedSets += 1
      const metrics = setMetrics(set, exercise.mode)
      externalVolume += metrics.externalVolume
      reps += metrics.reps
      bodyweightReps += metrics.bodyweightReps
      assistedReps += metrics.assistedReps
      distanceKm += metrics.distanceKm
      seconds += metrics.seconds
    }
  }

  return {
    externalVolume: Math.round(externalVolume),
    completedSets,
    reps,
    bodyweightReps,
    assistedReps,
    distanceKm: roundTo(distanceKm, 2),
    seconds,
    exerciseCount: workout.exercises.length,
  }
}

/** Epley estimate. Only meaningful for 1–12 reps and a real external load. */
export function estimate1RM(weightKg: number | null, reps: number | null): number | null {
  if (weightKg === null || reps === null) return null
  if (!Number.isFinite(weightKg) || !Number.isFinite(reps)) return null
  if (weightKg <= 0 || reps < 1 || reps > 12) return null
  return roundTo(weightKg * (1 + reps / 30), 1)
}

export function bestSet(sets: WorkoutSet[], mode: LoadMode): WorkoutSet | null {
  let best: WorkoutSet | null = null
  for (const set of sets) {
    if (!set.completed) continue
    const metrics = setMetrics(set, mode)
    if (!best) {
      best = set
      continue
    }
    const bestMetrics = setMetrics(best, mode)
    const comparable = mode === 'timed' || mode === 'distance' ? 'seconds' : 'externalVolume'
    const score = comparable === 'seconds' ? metrics.seconds : metrics.externalVolume
    const bestScore = comparable === 'seconds' ? bestMetrics.seconds : bestMetrics.externalVolume
    if (score > bestScore) best = set
  }
  return best
}

export interface ExercisePerformance {
  workoutId: string
  date: string
  name: string
  sets: WorkoutSet[]
  mode: LoadMode
  bestWeightKg: number | null
  bestReps: number | null
  volume: number
  oneRepMax: number | null
}

export function exercisePerformance(workout: WorkoutRecord, exerciseId: string): ExercisePerformance | null {
  const exercise = workout.exercises.find((item) => item.exerciseId === exerciseId)
  if (!exercise) return null
  const completed = exercise.sets.filter(isCompletedSet)
  if (completed.length === 0) return null

  let bestWeight: number | null = null
  let bestReps: number | null = null
  let oneRepMax: number | null = null
  let volume = 0

  for (const set of completed) {
    volume += setMetrics(set, exercise.mode).externalVolume
    const weight = set.weightKg ?? set.addedKg ?? null
    if (weight !== null && set.reps !== null) {
      if (bestWeight === null || weight > bestWeight) {
        bestWeight = weight
        bestReps = set.reps
      }
      const estimate = estimate1RM(weight, set.reps)
      if (estimate !== null && (oneRepMax === null || estimate > oneRepMax)) oneRepMax = estimate
    }
  }

  return {
    workoutId: workout.id,
    date: workout.date,
    name: workout.name,
    sets: completed,
    mode: exercise.mode,
    bestWeightKg: bestWeight,
    bestReps,
    volume: Math.round(volume),
    oneRepMax,
  }
}

export function exerciseHistory(workouts: WorkoutRecord[], exerciseId: string): ExercisePerformance[] {
  return workouts
    .map((workout) => exercisePerformance(workout, exerciseId))
    .filter((entry): entry is ExercisePerformance => entry !== null)
    .sort((a, b) => a.date.localeCompare(b.date))
}

/** The most recent earlier performance, used for "last time" hints. */
export function previousPerformance(
  workouts: WorkoutRecord[],
  exerciseId: string,
  excludeWorkoutId?: string,
): ExercisePerformance | null {
  const history = exerciseHistory(
    workouts.filter((workout) => workout.id !== excludeWorkoutId),
    exerciseId,
  )
  return history.at(-1) ?? null
}

export interface PersonalRecord {
  exerciseId: string
  name: string
  date: string
  workoutId: string
  heaviestKg: number | null
  heaviestReps: number | null
  oneRepMax: number | null
  mostReps: number | null
  bestVolume: number | null
  sessions: number
}

export function computePersonalRecords(
  workouts: WorkoutRecord[],
  exerciseId?: string,
): PersonalRecord[] {
  const map = new Map<string, PersonalRecord>()

  for (const workout of workouts) {
    for (const exercise of workout.exercises) {
      if (exerciseId && exercise.exerciseId !== exerciseId) continue
      const completed = exercise.sets.filter(isCompletedSet)
      if (completed.length === 0) continue

      const existing = map.get(exercise.exerciseId) ?? {
        exerciseId: exercise.exerciseId,
        name: exercise.name,
        date: workout.date,
        workoutId: workout.id,
        heaviestKg: null,
        heaviestReps: null,
        oneRepMax: null,
        mostReps: null,
        bestVolume: null,
        sessions: 0,
      }

      existing.sessions += 1
      let volume = 0
      for (const set of completed) {
        volume += setMetrics(set, exercise.mode).externalVolume
        const weight = set.weightKg ?? set.addedKg
        if (weight !== null && set.reps !== null && weight > 0) {
          if (existing.heaviestKg === null || weight > existing.heaviestKg) {
            existing.heaviestKg = weight
            existing.heaviestReps = set.reps
            existing.date = workout.date
            existing.workoutId = workout.id
          }
          const estimate = estimate1RM(weight, set.reps)
          if (estimate !== null && (existing.oneRepMax === null || estimate > existing.oneRepMax)) {
            existing.oneRepMax = estimate
          }
        }
        if (set.reps !== null) {
          const reps = set.reps
          if (existing.mostReps === null || reps > existing.mostReps) existing.mostReps = reps
        }
      }
      volume = Math.round(volume)
      if (volume > 0 && (existing.bestVolume === null || volume > existing.bestVolume)) {
        existing.bestVolume = volume
      }
      map.set(exercise.exerciseId, existing)
    }
  }

  return [...map.values()].sort((a, b) => b.date.localeCompare(a.date))
}

export interface MuscleSetCount {
  muscle: string
  sets: number
}

/** Working sets (warm-ups excluded) per muscle for workouts inside the range. */
export function weeklySetsByMuscle(
  workouts: WorkoutRecord[],
  musclesOf: (exerciseId: string) => string[],
  fromDate: string,
  toDate: string,
): MuscleSetCount[] {
  const counts = new Map<string, number>()
  for (const workout of workouts) {
    if (workout.date < fromDate || workout.date > toDate) continue
    for (const exercise of workout.exercises) {
      const workingSets = exercise.sets.filter(
        (set) => set.completed && set.type !== 'warmup',
      ).length
      if (workingSets === 0) continue
      for (const muscle of musclesOf(exercise.exerciseId)) {
        counts.set(muscle, (counts.get(muscle) ?? 0) + workingSets)
      }
    }
  }
  return [...counts.entries()]
    .map(([muscle, sets]) => ({ muscle, sets }))
    .sort((a, b) => b.sets - a.sets)
}

export function trainedMusclesRecently(
  workouts: WorkoutRecord[],
  musclesOf: (exerciseId: string) => string[],
  days = 7,
  today = new Date(),
): { muscle: string; lastDate: string | null }[] {
  const from = toDayKey(addDays(today, -days))
  const lastSeen = new Map<string, string>()
  for (const workout of workouts) {
    for (const exercise of workout.exercises) {
      if (!exercise.sets.some((set) => set.completed)) continue
      for (const muscle of musclesOf(exercise.exerciseId)) {
        const current = lastSeen.get(muscle)
        if (!current || workout.date > current) lastSeen.set(muscle, workout.date)
      }
    }
  }
  return [...lastSeen.entries()]
    .map(([muscle, lastDate]) => ({ muscle, lastDate: lastDate < from ? lastDate : null }))
    .sort((a, b) => (a.lastDate ?? '').localeCompare(b.lastDate ?? ''))
}

/* ----------------------------------------------------------------- weight */

export interface WeightPoint {
  date: string
  kg: number
}

export interface WeightTrendPoint extends WeightPoint {
  average: number
}

export function sortWeights(weights: WeightRecord[]): WeightPoint[] {
  const byDate = new Map<string, WeightPoint>()
  for (const weight of weights) {
    if (!Number.isFinite(weight.kg) || weight.kg <= 0) continue
    const existing = byDate.get(weight.date)
    if (!existing || weight.kg !== existing.kg) byDate.set(weight.date, { date: weight.date, kg: weight.kg })
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date))
}

/**
 * Trailing 7-day average. Days without a measurement are skipped rather than
 * filled with invented values.
 */
export function rollingAverageSeries(points: WeightPoint[], windowDays = 7): WeightTrendPoint[] {
  return points.map((point) => {
    const windowStart = toDayKey(addDays(fromDayKey(point.date), -(windowDays - 1)))
    const window = points.filter((item) => item.date >= windowStart && item.date <= point.date)
    const average = window.reduce((total, item) => total + item.kg, 0) / Math.max(1, window.length)
    return { ...point, average: roundTo(average, 2) }
  })
}

export interface TrendSummary {
  latest: WeightPoint | null
  latestAverage: number | null
  change7: number | null
  change30: number | null
  points: WeightTrendPoint[]
}

export function weightTrend(weights: WeightRecord[], today = new Date()): TrendSummary {
  const points = rollingAverageSeries(sortWeights(weights))
  const latest = points.at(-1) ?? null
  const todayKeyValue = toDayKey(today)

  const averageBefore = (days: number): number | null => {
    const windowStart = toDayKey(addDays(today, -days))
    const window = points.filter((point) => point.date >= windowStart && point.date <= todayKeyValue)
    if (window.length === 0) return null
    return roundTo(window.reduce((total, item) => total + item.kg, 0) / window.length, 2)
  }

  const current7 = averageBefore(6)
  const previous7 = (() => {
    const start = toDayKey(addDays(today, -13))
    const end = toDayKey(addDays(today, -7))
    const window = points.filter((point) => point.date >= start && point.date <= end)
    if (window.length === 0 || current7 === null) return null
    return roundTo(window.reduce((total, item) => total + item.kg, 0) / window.length, 2)
  })()

  const current30 = averageBefore(29)
  const previous30 = (() => {
    const start = toDayKey(addDays(today, -59))
    const end = toDayKey(addDays(today, -30))
    const window = points.filter((point) => point.date >= start && point.date <= end)
    if (window.length === 0 || current30 === null) return null
    return roundTo(window.reduce((total, item) => total + item.kg, 0) / window.length, 2)
  })()

  return {
    latest,
    latestAverage: latest?.average ?? null,
    change7: current7 !== null && previous7 !== null ? roundTo(current7 - previous7, 2) : null,
    change30: current30 !== null && previous30 !== null ? roundTo(current30 - previous30, 2) : null,
    points,
  }
}

/* ------------------------------------------------------------------ steps */

export interface StepsSummary {
  today: number
  week: number
  weekAverage: number | null
  monthAverage: number | null
  recordedDays: number
  best: { date: string; steps: number } | null
  series: { date: string; steps: number }[]
}

export function stepsSummary(steps: StepRecord[], today = new Date()): StepsSummary {
  const byDate = new Map<string, number>()
  for (const record of steps) {
    if (!Number.isFinite(record.steps) || record.steps < 0) continue
    byDate.set(record.date, Math.max(byDate.get(record.date) ?? 0, record.steps))
  }
  const series = [...byDate.entries()]
    .map(([date, value]) => ({ date, steps: value }))
    .sort((a, b) => a.date.localeCompare(b.date))

  // The week starts on Sunday, matching the rest of the app.
  const weekStart = toDayKey(addDays(today, -today.getDay()))
  const todayKeyValue = toDayKey(today)
  const weekRecords = series.filter((item) => item.date >= weekStart && item.date <= todayKeyValue)
  const monthStart = toDayKey(new Date(today.getFullYear(), today.getMonth(), 1))
  const monthRecords = series.filter((item) => item.date >= monthStart && item.date <= todayKeyValue)

  const average = (records: { steps: number }[]): number | null => {
    if (records.length === 0) return null
    return Math.round(records.reduce((total, item) => total + item.steps, 0) / records.length)
  }

  return {
    today: byDate.get(todayKeyValue) ?? 0,
    week: weekRecords.reduce((total, item) => total + item.steps, 0),
    weekAverage: average(weekRecords),
    monthAverage: average(monthRecords),
    recordedDays: series.length,
    best: series.reduce<{ date: string; steps: number } | null>(
      (best, item) => (!best || item.steps > best.steps ? item : best),
      null,
    ),
    series,
  }
}

/* -------------------------------------------------------------- nutrition */

export interface MacroAverage {
  /** Only days with at least one diary entry are averaged. */
  kcal: number | null
  protein: number | null
  carbs: number | null
  fat: number | null
  fiber: number | null
  loggedDays: number
}

/** Averages per logged day. Unlogged days are not treated as zero intake. */
export function nutritionAverage(diary: DiaryEntry[], days: number, today = new Date()): MacroAverage {
  const from = toDayKey(addDays(today, -(days - 1)))
  const to = toDayKey(today)
  const byDay = new Map<string, DiaryEntry[]>()
  for (const entry of diary) {
    if (entry.date < from || entry.date > to) continue
    const list = byDay.get(entry.date) ?? []
    list.push(entry)
    byDay.set(entry.date, list)
  }

  const sums = { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }
  let loggedDays = 0
  for (const entries of byDay.values()) {
    if (entries.length === 0) continue
    loggedDays += 1
    for (const entry of entries) {
      sums.kcal += entry.nutrients.kcal ?? 0
      sums.protein += entry.nutrients.protein ?? 0
      sums.carbs += entry.nutrients.carbs ?? 0
      sums.fat += entry.nutrients.fat ?? 0
      sums.fiber += entry.nutrients.fiber ?? 0
    }
  }

  if (loggedDays === 0) {
    return { kcal: null, protein: null, carbs: null, fat: null, fiber: null, loggedDays: 0 }
  }
  return {
    kcal: Math.round(sums.kcal / loggedDays),
    protein: roundTo(sums.protein / loggedDays, 1),
    carbs: roundTo(sums.carbs / loggedDays, 1),
    fat: roundTo(sums.fat / loggedDays, 1),
    fiber: roundTo(sums.fiber / loggedDays, 1),
    loggedDays,
  }
}

export function workoutDaysInRange(workouts: WorkoutRecord[], fromDate: string, toDate: string): string[] {
  return [...new Set(workouts.filter((w) => w.date >= fromDate && w.date <= toDate).map((w) => w.date))].sort()
}

export function lastWorkout(workouts: WorkoutRecord[]): WorkoutRecord | null {
  return [...workouts].sort((a, b) => b.date.localeCompare(a.date)).at(0) ?? null
}

export function exerciseNameKey(exercise: WorkoutExercise, language: 'he' | 'en'): string {
  return language === 'en' && exercise.nameEn ? exercise.nameEn : exercise.name
}
