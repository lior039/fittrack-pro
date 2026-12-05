import { createId } from '../lib/id'
import { todayKey } from '../lib/format'
import { readAll, putRecord, deleteRecord, readRecord, writeAtomic } from './index'
import type {
  ActiveWorkoutState,
  RoutineRecord,
  WorkoutExercise,
  WorkoutRecord,
  WorkoutSet,
} from './types'

export const ACTIVE_WORKOUT_KEY = 'current' as const

export function emptySet(type: WorkoutSet['type'] = 'normal'): WorkoutSet {
  return {
    id: createId('set'),
    type,
    weightKg: null,
    addedKg: null,
    reps: null,
    durationSec: null,
    distanceKm: null,
    rpe: null,
    rir: null,
    completed: false,
  }
}

export function exerciseFromLibrary(
  exerciseId: string,
  name: string,
  nameEn: string,
  mode: WorkoutExercise['mode'],
  sets = 3,
): WorkoutExercise {
  return {
    id: createId('wex'),
    exerciseId,
    name,
    nameEn,
    mode,
    sets: Array.from({ length: sets }, () => emptySet()),
    notes: '',
    supersetGroup: null,
    restSec: null,
  }
}

export function createWorkout(options: {
  name: string
  date?: string
  routineId?: string | null
  exercises?: WorkoutExercise[]
}): WorkoutRecord {
  const now = new Date()
  return {
    id: createId('workout'),
    date: options.date ?? todayKey(now),
    name: options.name,
    notes: '',
    exercises: options.exercises ?? [],
    startedAt: now.toISOString(),
    endedAt: null,
    completed: false,
    routineId: options.routineId ?? null,
    durationSec: null,
    bodyweightKg: null,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  }
}

export async function listWorkouts(dbName?: string): Promise<WorkoutRecord[]> {
  const workouts = await readAll<WorkoutRecord>('workouts', dbName)
  return workouts.sort((a, b) => `${b.date}${b.startedAt}`.localeCompare(`${a.date}${a.startedAt}`))
}

export async function saveWorkout(workout: WorkoutRecord, dbName?: string): Promise<void> {
  await putRecord('workouts', { ...workout, updatedAt: new Date().toISOString() }, dbName)
}

export async function deleteWorkout(id: string, dbName?: string): Promise<void> {
  await deleteRecord('workouts', id, dbName)
}

export async function getActiveWorkout(dbName?: string): Promise<ActiveWorkoutState | null> {
  const state = await readRecord<ActiveWorkoutState>('active', ACTIVE_WORKOUT_KEY, dbName)
  return state ?? null
}

export async function setActiveWorkout(state: ActiveWorkoutState, dbName?: string): Promise<void> {
  await putRecord('active', state, dbName)
}

export async function clearActiveWorkout(dbName?: string): Promise<void> {
  await deleteRecord('active', ACTIVE_WORKOUT_KEY, dbName)
}

/** Finishes the active session: stamps the end time and writes it to history. */
export async function finishActiveWorkout(
  state: ActiveWorkoutState,
  dbName?: string,
): Promise<WorkoutRecord> {
  const finished: WorkoutRecord = {
    ...state.workout,
    completed: true,
    endedAt: new Date().toISOString(),
    durationSec: Math.round(state.workout.durationSec ?? 0),
    updatedAt: new Date().toISOString(),
  }
  await writeAtomic(
    [
      { store: 'workouts', values: [finished] },
      { store: 'active', values: [] },
    ],
    dbName,
  )
  // `active` is cleared separately because writeAtomic only puts values.
  await clearActiveWorkout(dbName)
  return finished
}

export async function listRoutines(dbName?: string): Promise<RoutineRecord[]> {
  const routines = await readAll<RoutineRecord>('routines', dbName)
  return routines.sort((a, b) => a.name.localeCompare(b.name))
}

export async function saveRoutine(routine: RoutineRecord, dbName?: string): Promise<void> {
  await putRecord('routines', { ...routine, updatedAt: new Date().toISOString() }, dbName)
}

export async function deleteRoutine(id: string, dbName?: string): Promise<void> {
  await deleteRecord('routines', id, dbName)
}

/** Copies a routine into a fresh workout session with ready-to-use sets. */
export function workoutFromRoutine(
  routine: RoutineRecord,
  exercises: { exerciseId: string; name: string; nameEn: string; mode: WorkoutExercise['mode'] }[],
): WorkoutRecord {
  const mapped: WorkoutExercise[] = []
  for (const item of routine.items) {
    const found = exercises.find((entry) => entry.exerciseId === item.exerciseId)
    if (!found) continue
    const exercise = exerciseFromLibrary(found.exerciseId, found.name, found.nameEn, found.mode, item.sets)
    exercise.restSec = item.restSec
    exercise.notes = item.notes
    mapped.push(exercise)
  }
  return createWorkout({ name: routine.name, routineId: routine.id, exercises: mapped })
}
