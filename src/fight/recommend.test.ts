import { describe, expect, it } from 'vitest'
import type { ActivityRecord, WorkoutRecord } from '../db/types'
import { recommend } from './recommend'
import { createDefaultProfile } from './safety'

const today = '2026-12-31'
const yesterday = '2026-12-30'
const base = {
  profile: createDefaultProfile(),
  today,
  yesterday,
  workouts: [] as WorkoutRecord[],
  activities: [] as ActivityRecord[],
  recovery: null,
  fightSessions: [],
  readiness: null,
}

const legWorkout = {
  id: 'w1',
  date: yesterday,
  completed: true,
  exercises: [{ exerciseId: 'back-squat', sets: Array.from({ length: 6 }, () => ({ completed: true })) }],
} as unknown as WorkoutRecord

describe('recommend', () => {
  it('stops on pain whatever else was logged', () => {
    expect(recommend({ ...base, readiness: 'pain', workouts: [legWorkout] }).mode).toBe('stop')
  })

  it('says so when no activity is logged, and follows the plan', () => {
    const r = recommend(base)
    expect(r.mode).toBe('plan')
    expect(r.dataNote).toMatch(/אין לי נתוני פעילות/)
  })

  it('removes kicks the day after a leg-heavy workout, with the reason', () => {
    const r = recommend({ ...base, workouts: [legWorkout] })
    expect(r).toMatchObject({ mode: 'hands-focus', noKicks: true, dataNote: null })
    expect(r.reason).toMatch(/אתמול היה אימון רגליים/)
  })

  it('suggests recovery after a hard basketball game today', () => {
    const game = { id: 'a1', date: today, type: 'basketball', minutes: 90, intensity: 'moderate' } as ActivityRecord
    const r = recommend({ ...base, activities: [game] })
    expect(r).toMatchObject({ mode: 'recovery', minutes: 15 })
    expect(r.reason).toMatch(/היום היה כדורסל/)
  })

  it('ignores activity older than yesterday', () => {
    const old = { id: 'a2', date: '2026-12-20', type: 'running', minutes: 90, intensity: 'vigorous' } as ActivityRecord
    expect(recommend({ ...base, activities: [old] }).mode).toBe('plan')
  })
})
