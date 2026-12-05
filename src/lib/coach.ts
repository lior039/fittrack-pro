import type { GoalType } from '../db/types'

export interface CoachInput {
  workoutsThisWeek: number
  /** Whole days since the last completed workout, or null when there is none. */
  daysSinceLastWorkout: number | null
  caloriesToday: number | null
  calorieGoal: number
  proteinAvg7: number | null
  proteinGoal: number | null
  sleepAvg7: number | null
  sorenessAvg7: number | null
  /** Positive = gained, negative = lost, kg over 7 days. */
  weightChange7: number | null
  weightKg: number | null
  stepsToday: number | null
  stepGoal: number | null
  plannedToday: string | null
  goalType: GoalType
}

export type CoachTone = 'good' | 'attention'

export interface CoachTip {
  code:
    | 'tipPlanned'
    | 'tipNoPlan'
    | 'tipNoWorkout'
    | 'tipWorkoutLow'
    | 'tipProteinLow'
    | 'tipCaloriesOver'
    | 'tipCaloriesUnder'
    | 'tipSleepLow'
    | 'tipSorenessHigh'
    | 'tipWeightLoss'
    | 'tipWeightGain'
    | 'tipStepsLow'
    | 'tipHydration'
  tone: CoachTone
  /** Values interpolated into the translated sentence. */
  values: Record<string, string>
  /** Higher sorts first. */
  priority: number
}

const round1 = (value: number): string => String(Math.round(value * 10) / 10)

/**
 * Builds at most `limit` suggestions. Every rule needs real data; when a value
 * is missing the rule is skipped rather than guessed, so an empty profile
 * produces an empty list instead of invented advice.
 */
export function buildCoachTips(input: CoachInput, limit = 4): CoachTip[] {
  const tips: CoachTip[] = []

  if (input.plannedToday) {
    tips.push({
      code: 'tipPlanned',
      tone: 'good',
      values: { name: input.plannedToday },
      priority: 95,
    })
  } else if (input.workoutsThisWeek === 0) {
    tips.push({ code: 'tipNoPlan', tone: 'attention', values: {}, priority: 40 })
  }

  if (input.daysSinceLastWorkout !== null && input.daysSinceLastWorkout >= 4) {
    tips.push({
      code: 'tipNoWorkout',
      tone: 'attention',
      values: { days: String(input.daysSinceLastWorkout) },
      priority: 90,
    })
  } else if (input.workoutsThisWeek > 0 && input.workoutsThisWeek < 3) {
    tips.push({
      code: 'tipWorkoutLow',
      tone: 'attention',
      values: { count: String(input.workoutsThisWeek) },
      priority: 60,
    })
  }

  if (
    input.proteinGoal !== null &&
    input.proteinGoal > 0 &&
    input.proteinAvg7 !== null &&
    input.proteinAvg7 < input.proteinGoal * 0.8
  ) {
    tips.push({
      code: 'tipProteinLow',
      tone: 'attention',
      values: { value: round1(input.proteinAvg7), goal: round1(input.proteinGoal) },
      priority: 80,
    })
  }

  if (input.caloriesToday !== null && input.calorieGoal > 0) {
    const delta = input.caloriesToday - input.calorieGoal
    if (delta > input.calorieGoal * 0.1) {
      tips.push({
        code: 'tipCaloriesOver',
        tone: 'attention',
        values: { value: String(Math.round(input.caloriesToday)), goal: String(input.calorieGoal) },
        priority: 70,
      })
    } else if (delta < 0) {
      tips.push({
        code: 'tipCaloriesUnder',
        tone: 'good',
        values: { value: String(Math.round(-delta)) },
        priority: 30,
      })
    }
  }

  if (input.sleepAvg7 !== null && input.sleepAvg7 > 0 && input.sleepAvg7 < 7) {
    tips.push({
      code: 'tipSleepLow',
      tone: 'attention',
      values: { value: round1(input.sleepAvg7) },
      priority: 75,
    })
  }

  if (input.sorenessAvg7 !== null && input.sorenessAvg7 >= 3.5) {
    tips.push({
      code: 'tipSorenessHigh',
      tone: 'attention',
      values: { value: round1(input.sorenessAvg7) },
      priority: 65,
    })
  }

  if (input.weightChange7 !== null && input.weightKg !== null && input.weightKg > 0) {
    const change = input.weightChange7
    if (change <= -0.5 && Math.abs(change) / input.weightKg > 0.012) {
      tips.push({
        code: 'tipWeightLoss',
        tone: 'attention',
        values: { value: round1(Math.abs(change)) },
        priority: 55,
      })
    } else if (change >= 0.5) {
      const wanted = input.goalType === 'gain' || input.goalType === 'recomp'
      tips.push({
        code: 'tipWeightGain',
        tone: wanted ? 'good' : 'attention',
        values: { value: round1(change) },
        priority: 45,
      })
    }
  }

  if (
    input.stepGoal !== null &&
    input.stepGoal > 0 &&
    input.stepsToday !== null &&
    input.stepsToday < input.stepGoal * 0.6
  ) {
    tips.push({
      code: 'tipStepsLow',
      tone: 'attention',
      values: { value: String(input.stepsToday), goal: String(input.stepGoal) },
      priority: 35,
    })
  }

  return tips.sort((a, b) => b.priority - a.priority).slice(0, limit)
}

/** Readiness 0–100 from reported sleep, soreness, energy and stress. */
export function recoveryScore(input: {
  sleepHours: number | null
  soreness: number | null
  energy: number | null
  stress: number | null
}): number | null {
  // Normalise by the weight of the components that were actually reported.
  let total = 0
  let possible = 0
  if (input.sleepHours !== null) {
    total += clamp01(input.sleepHours / 8) * 40
    possible += 40
  }
  if (input.energy !== null) {
    total += clamp01((input.energy - 1) / 4) * 30
    possible += 30
  }
  if (input.soreness !== null) {
    total += (1 - clamp01((input.soreness - 1) / 4)) * 20
    possible += 20
  }
  if (input.stress !== null) {
    total += (1 - clamp01((input.stress - 1) / 4)) * 10
    possible += 10
  }
  if (possible === 0) return null
  return Math.round((total / possible) * 100)
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}
