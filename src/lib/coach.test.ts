import { describe, expect, it } from 'vitest'
import { buildCoachTips, recoveryScore, type CoachInput } from './coach'

const base: CoachInput = {
  workoutsThisWeek: 2,
  daysSinceLastWorkout: 1,
  caloriesToday: 1800,
  calorieGoal: 2000,
  proteinAvg7: 140,
  proteinGoal: 150,
  sleepAvg7: 7.5,
  sorenessAvg7: 2,
  weightChange7: -0.2,
  weightKg: 78,
  stepsToday: 7000,
  stepGoal: 8000,
  plannedToday: null,
  goalType: 'maintain',
}

describe('smart coach', () => {
  it('returns no tips when there is nothing to act on', () => {
    expect(buildCoachTips({ ...base, workoutsThisWeek: 3, caloriesToday: 2000 })).toEqual([])
  })

  it('never invents advice for a brand new profile', () => {
    const tips = buildCoachTips({
      workoutsThisWeek: 0,
      daysSinceLastWorkout: null,
      caloriesToday: null,
      calorieGoal: 2000,
      proteinAvg7: null,
      proteinGoal: null,
      sleepAvg7: null,
      sorenessAvg7: null,
      weightChange7: null,
      weightKg: null,
      stepsToday: null,
      stepGoal: null,
      plannedToday: null,
      goalType: 'maintain',
    })
    expect(tips.map((tip) => tip.code)).toEqual(['tipNoPlan'])
  })

  it('prioritises a planned session and limits the list', () => {
    const tips = buildCoachTips({
      ...base,
      plannedToday: 'Push A',
      sleepAvg7: 5.5,
      proteinAvg7: 90,
      sorenessAvg7: 4,
    })
    expect(tips[0]?.code).toBe('tipPlanned')
    expect(tips[0]?.values.name).toBe('Push A')
    expect(tips.length).toBeLessThanOrEqual(4)
  })

  it('flags a long break from training', () => {
    const tips = buildCoachTips({ ...base, daysSinceLastWorkout: 9 })
    const tip = tips.find((entry) => entry.code === 'tipNoWorkout')
    expect(tip?.values.days).toBe('9')
    expect(tip?.tone).toBe('attention')
  })

  it('treats rapid loss relative to body weight as worth attention', () => {
    const tips = buildCoachTips({ ...base, weightChange7: -2, weightKg: 70 })
    expect(tips.some((tip) => tip.code === 'tipWeightLoss')).toBe(true)
  })

  it('scores recovery only from reported values', () => {
    expect(recoveryScore({ sleepHours: null, soreness: null, energy: null, stress: null })).toBeNull()
    expect(recoveryScore({ sleepHours: 8, energy: 5, soreness: 1, stress: 1 })).toBe(100)
    const partial = recoveryScore({ sleepHours: 8, energy: null, soreness: null, stress: null })
    expect(partial).toBe(100)
    const poor = recoveryScore({ sleepHours: 4, energy: 1, soreness: 5, stress: 5 })
    expect(poor).toBe(20)
  })
})
