import { describe, expect, it } from 'vitest'
import {
  EXERCISES,
  EXERCISE_MAP,
  MUSCLES,
  countsByMuscle,
  getExercise,
  musclesOf,
  searchExercises,
  substitutesFor,
} from './exercises'
import { BUILTIN_FOODS, FOOD_COUNT } from './foods'
import { BUILTIN_ROUTINES } from './templates'
import { BOXING_DRILLS } from './boxing'
import { NUTRIENT_KEYS } from '../db/types'

describe('exercise library', () => {
  it('has unique ids and complete bilingual text', () => {
    const ids = new Set<string>()
    for (const exercise of EXERCISES) {
      expect(ids.has(exercise.id)).toBe(false)
      ids.add(exercise.id)
      expect(exercise.name.trim().length).toBeGreaterThan(0)
      expect(exercise.nameEn.trim().length).toBeGreaterThan(0)
      expect(exercise.setup.length).toBeGreaterThan(10)
      expect(exercise.execution.length).toBeGreaterThan(10)
      expect(exercise.mistakes.length).toBeGreaterThan(5)
      expect(exercise.safety.length).toBeGreaterThan(5)
      expect(exercise.source.trim().length).toBeGreaterThan(0)
    }
    expect(ids.size).toBe(EXERCISES.length)
    expect(EXERCISES.length).toBeGreaterThanOrEqual(100)
    expect(EXERCISE_MAP.size).toBe(EXERCISES.length)
  })

  it('uses only known muscles and valid alternative ids', () => {
    const muscleIds = new Set(MUSCLES.map((muscle) => muscle.id))
    for (const exercise of EXERCISES) {
      expect(muscleIds.has(exercise.primaryMuscle)).toBe(true)
      for (const muscle of exercise.secondaryMuscles) expect(muscleIds.has(muscle)).toBe(true)
      for (const alternative of exercise.alternatives) {
        expect(EXERCISE_MAP.has(alternative)).toBe(true)
      }
    }
  })

  it('covers every muscle group with several exercises', () => {
    for (const muscle of MUSCLES) {
      const count = EXERCISES.filter(
        (exercise) =>
          exercise.primaryMuscle === muscle.id || exercise.secondaryMuscles.includes(muscle.id),
      ).length
      expect(count).toBeGreaterThanOrEqual(5)
    }
  })

  it('reaches the 1.1 library scale with valid filters', () => {
    expect(EXERCISES.length).toBeGreaterThanOrEqual(200)
    const counts = countsByMuscle()
    expect(Object.values(counts).reduce((sum, value) => sum + value, 0)).toBe(EXERCISES.length)
    expect(searchExercises({ difficulty: 'advanced' }).length).toBeGreaterThan(10)
    expect(searchExercises({ equipment: 'bands' }).length).toBeGreaterThan(5)
  })

  it('offers substitutes from the same primary muscle', () => {
    const source = getExercise('bb-bench-press')!
    const options = substitutesFor(source.id)
    expect(options.length).toBeGreaterThan(0)
    expect(options.every((option) => option.id !== source.id)).toBe(true)
    expect(options[0]?.primaryMuscle).toBe(source.primaryMuscle)
    expect(substitutesFor('missing-id')).toEqual([])
  })

  it('searches by Hebrew, English and muscle', () => {
    expect(searchExercises({ query: 'bench' }).length).toBeGreaterThan(0)
    expect(searchExercises({ query: 'לחיצת חזה' }).length).toBeGreaterThan(0)
    const chest = searchExercises({ muscle: 'chest' })
    expect(chest.every((exercise) => getExercise(exercise.id) !== undefined)).toBe(true)
    expect(chest.length).toBeGreaterThan(5)
    expect(musclesOf('bb-bench-press')).toContain('chest')
    expect(musclesOf('missing-id')).toEqual([])
  })
})

describe('food library', () => {
  it('has unique ids and only valid nutrient values', () => {
    const ids = new Set<string>()
    for (const food of BUILTIN_FOODS) {
      expect(ids.has(food.id)).toBe(false)
      ids.add(food.id)
      expect(food.name.trim().length).toBeGreaterThan(0)
      expect(food.nameEn.trim().length).toBeGreaterThan(0)
      expect(food.source.trim().length).toBeGreaterThan(0)
      expect(food.verified).toBe(false)
      for (const key of NUTRIENT_KEYS) {
        const value = food.per100[key]
        expect(value === null || (typeof value === 'number' && Number.isFinite(value))).toBe(true)
        if (value !== null) expect(value).toBeGreaterThanOrEqual(0)
      }
      for (const serving of food.servings) {
        expect(serving.grams).toBeGreaterThan(0)
        expect(serving.label.trim().length).toBeGreaterThan(0)
      }
    }
    expect(FOOD_COUNT).toBeGreaterThanOrEqual(250)
  })

  it('covers protein, carbs, vegetables and fruit', () => {
    const categories = new Set(BUILTIN_FOODS.map((food) => food.category))
    for (const category of ['protein', 'carbs', 'vegetables', 'fruit']) {
      expect(categories.has(category as never)).toBe(true)
    }
  })
})

describe('built-in plans', () => {
  it('reference only existing exercises with valid set ranges', () => {
    expect(BUILTIN_ROUTINES.length).toBeGreaterThanOrEqual(8)
    for (const routine of BUILTIN_ROUTINES) {
      expect(routine.items.length).toBeGreaterThan(0)
      expect(routine.daysPerWeek).toBeGreaterThan(0)
      for (const item of routine.items) {
        expect(EXERCISE_MAP.has(item.exerciseId)).toBe(true)
        expect(item.sets).toBeGreaterThan(0)
        expect(item.repsHigh).toBeGreaterThanOrEqual(item.repsLow)
        expect(item.restSec === null || item.restSec >= 0).toBe(true)
      }
    }
  })

  it('keeps unique built-in keys', () => {
    const keys = BUILTIN_ROUTINES.map((routine) => routine.builtinKey)
    expect(new Set(keys).size).toBe(keys.length)
  })
})

describe('boxing drills', () => {
  it('documents every drill in both languages', () => {
    expect(BOXING_DRILLS.length).toBeGreaterThanOrEqual(5)
    for (const drill of BOXING_DRILLS) {
      expect(drill.name.trim().length).toBeGreaterThan(0)
      expect(drill.nameEn.trim().length).toBeGreaterThan(0)
      expect(drill.description.trim().length).toBeGreaterThan(10)
      expect(drill.descriptionEn.trim().length).toBeGreaterThan(10)
    }
  })
})
