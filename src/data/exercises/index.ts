import { armExercises } from './arms'
import { backExercises } from './back'
import { chestExercises } from './chest'
import { CONDITIONING_EXERCISES } from './conditioning'
import { CORE_EXERCISES } from './core'
import { EXTRA_EXERCISES } from './extra'
import { legExercises } from './legs'
import { shoulderExercises } from './shoulders'
import { MUSCLES, buildExercise, type Exercise, type Muscle } from './types'

export type { Exercise, Muscle, Equipment, ExerciseCategory, Difficulty } from './types'
export { MUSCLES, EQUIPMENT } from './types'

export const EXERCISES: Exercise[] = [
  ...chestExercises.map(buildExercise),
  ...backExercises.map(buildExercise),
  ...shoulderExercises.map(buildExercise),
  ...armExercises.map(buildExercise),
  ...legExercises.map(buildExercise),
  ...CORE_EXERCISES,
  ...CONDITIONING_EXERCISES,
  ...EXTRA_EXERCISES.map(buildExercise),
]

export const EXERCISE_MAP: Map<string, Exercise> = new Map(
  EXERCISES.map((exercise) => [exercise.id, exercise]),
)

export function getExercise(id: string): Exercise | undefined {
  return EXERCISE_MAP.get(id)
}

/** Muscles credited for a working set: primary first, then secondary. */
export function musclesOf(exerciseId: string): Muscle[] {
  const exercise = EXERCISE_MAP.get(exerciseId)
  if (!exercise) return []
  return [exercise.primaryMuscle, ...exercise.secondaryMuscles]
}

const normalize = (value: string): string =>
  value.toLowerCase().replace(/["'׳״]/g, '').replace(/\s+/g, ' ').trim()

export interface ExerciseFilter {
  query?: string
  muscle?: Muscle | 'all'
  equipment?: Exercise['equipment'] | 'all'
  location?: 'gym' | 'home' | 'both' | 'all'
  category?: Exercise['category'] | 'all'
  difficulty?: Exercise['difficulty'] | 'all'
}

export function searchExercises(filter: ExerciseFilter = {}): Exercise[] {
  const query = normalize(filter.query ?? '')
  const words = query ? query.split(' ') : []
  return EXERCISES.filter((exercise) => {
    if (filter.muscle && filter.muscle !== 'all') {
      if (exercise.primaryMuscle !== filter.muscle && !exercise.secondaryMuscles.includes(filter.muscle)) {
        return false
      }
    }
    if (filter.equipment && filter.equipment !== 'all' && exercise.equipment !== filter.equipment) {
      return false
    }
    if (filter.category && filter.category !== 'all' && exercise.category !== filter.category) {
      return false
    }
    if (filter.difficulty && filter.difficulty !== 'all' && exercise.difficulty !== filter.difficulty) {
      return false
    }
    if (filter.location && filter.location !== 'all') {
      if (filter.location !== 'both' && exercise.location !== filter.location && exercise.location !== 'both') {
        return false
      }
    }
    if (words.length === 0) return true
    const haystack = [exercise.name, exercise.nameEn, ...exercise.aliases].map(normalize)
    return haystack.some((candidate) => words.every((word) => candidate.includes(word)))
  })
}

export const EXERCISE_COUNT = EXERCISES.length

/**
 * Substitutions: same primary muscle first, then the same equipment, then the
 * same movement category. Only library entries are returned, so the UI can
 * always render the result.
 */
export function substitutesFor(exerciseId: string, limit = 4): Exercise[] {
  const source = EXERCISE_MAP.get(exerciseId)
  if (!source) return []
  const scored = EXERCISES.filter((candidate) => candidate.id !== source.id).map((candidate) => {
    let score = 0
    if (candidate.primaryMuscle === source.primaryMuscle) score += 4
    if (candidate.equipment === source.equipment) score += 2
    if (candidate.category === source.category) score += 1
    if (candidate.location === source.location) score += 1
    if (candidate.secondaryMuscles.some((muscle) => source.secondaryMuscles.includes(muscle))) score += 1
    return { candidate, score }
  })
  return scored
    .filter((entry) => entry.score >= 4)
    .sort((a, b) => b.score - a.score || a.candidate.nameEn.localeCompare(b.candidate.nameEn))
    .slice(0, limit)
    .map((entry) => entry.candidate)
}

/** Exercise counts per primary muscle, used by the interactive muscle map. */
export function countsByMuscle(): Record<Muscle, number> {
  const counts = Object.fromEntries(MUSCLES.map((muscle) => [muscle.id, 0])) as Record<Muscle, number>
  for (const exercise of EXERCISES) counts[exercise.primaryMuscle] += 1
  return counts
}
