import { useCallback, useEffect, useMemo, useState } from 'react'
import { useI18n } from '../../i18n/I18nProvider'
import { useSettings } from '../../state/SettingsProvider'
import { navigate, goBack } from '../../navigation'
import { Button, ConfirmDialog, EmptyState, Sheet, Toast } from '../../components/ui'
import { CheckIcon, DumbbellIcon, PauseIcon, PlayIcon, PlusIcon, SearchIcon, TrashIcon } from '../../components/icons'
import { EXERCISES, getExercise, musclesOf } from '../../data/exercises'
import { searchExercises } from '../../data/exercises'
import type { Exercise } from '../../data/exercises'
import {
  clearActiveWorkout,
  createWorkout,
  emptySet,
  exerciseFromLibrary,
  finishActiveWorkout,
  getActiveWorkout,
  listWorkouts,
  setActiveWorkout,
} from '../../db/workouts'
import type { ActiveWorkoutState, LoadMode, WorkoutExercise, WorkoutRecord, WorkoutSet } from '../../db/types'
import { activeElapsedMs, playBell, restRemaining, vibrate } from '../../lib/timer'
import { bestSet, computePersonalRecords, previousPerformance } from '../../lib/analysis'
import { displayWeight, formatClock, toKg } from '../../lib/format'

function defaultSetWeight(exercise: WorkoutExercise): number | null {
  const last = [...exercise.sets].reverse().find((set) => set.completed && set.weightKg !== null)
  return last?.weightKg ?? null
}

function modeLabel(mode: LoadMode, t: ReturnType<typeof useI18n>['t']): string {
  if (mode === 'bodyweight') return t.workouts.modeBodyweight
  if (mode === 'weightedBodyweight') return t.workouts.modeWeighted
  if (mode === 'assisted') return t.workouts.modeAssisted
  if (mode === 'timed') return t.workouts.modeTimed
  if (mode === 'distance') return t.workouts.modeDistance
  return t.workouts.modeWeight
}

export function ActiveWorkoutScreen() {
  const { t, formatNumber } = useI18n()
  const { settings } = useSettings()
  const units = settings.units

  const [state, setState] = useState<ActiveWorkoutState | null | undefined>(undefined)
  const [history, setHistory] = useState<WorkoutRecord[]>([])
  const [now, setNow] = useState(() => Date.now())
  const [restEndAt, setRestEndAt] = useState<number | null>(null)
  const [restTotal, setRestTotal] = useState(0)
  const [toast, setToast] = useState<string | null>(null)
  const [sheet, setSheet] = useState<'exercise' | null>(null)
  const [query, setQuery] = useState('')
  const [confirm, setConfirm] = useState<'finish' | 'discard' | null>(null)
  const [newPr, setNewPr] = useState(false)

  const load = useCallback(async () => {
    const [active, workouts] = await Promise.all([getActiveWorkout(), listWorkouts()])
    setState(active)
    setHistory(workouts)
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const running = state !== null && state !== undefined && state.pausedAtMs === null

  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [running])

  const restLeft = restEndAt === null ? 0 : restRemaining(restEndAt, now)

  useEffect(() => {
    if (restEndAt === null) return
    if (restLeft > 0) return
    setRestEndAt(null)
    if (settings.rest.sound) playBell('rest')
    if (settings.rest.vibration) vibrate([120, 60, 120])
    setToast(t.workouts.restDone)
  }, [restLeft, restEndAt, settings.rest.sound, settings.rest.vibration, t.workouts.restDone])

  const persist = useCallback(
    async (next: ActiveWorkoutState) => {
      setState(next)
      await setActiveWorkout({ ...next, updatedAt: new Date().toISOString() })
    },
    [],
  )

  const mutateWorkout = useCallback(
    (updater: (workout: WorkoutRecord) => WorkoutRecord) => {
      setState((current) => {
        if (!current) return current
        const next = { ...current, workout: updater(current.workout) }
        void setActiveWorkout({ ...next, updatedAt: new Date().toISOString() })
        return next
      })
    },
    [],
  )

  const startWorkout = async (name: string) => {
    const workout = createWorkout({ name })
    const next: ActiveWorkoutState = {
      id: 'current',
      workout,
      startedAtMs: Date.now(),
      pausedAtMs: null,
      pausedTotalMs: 0,
      updatedAt: new Date().toISOString(),
    }
    setNow(Date.now())
    await persist(next)
  }

  const pause = async () => {
    if (!state || state.pausedAtMs !== null) return
    await persist({ ...state, pausedAtMs: Date.now() })
  }

  const resume = async () => {
    if (!state || state.pausedAtMs === null) return
    const pausedFor = Date.now() - state.pausedAtMs
    await persist({
      ...state,
      pausedAtMs: null,
      pausedTotalMs: state.pausedTotalMs + pausedFor,
    })
  }

  const addExercise = (exercise: Exercise) => {
    mutateWorkout((workout) => ({
      ...workout,
      exercises: [
        ...workout.exercises,
        exerciseFromLibrary(exercise.id, exercise.name, exercise.nameEn, exercise.mode, 3),
      ],
    }))
    setSheet(null)
    setQuery('')
    setToast(t.workouts.exerciseAdded)
  }

  const updateSet = (exerciseId: string, setId: string, patch: Partial<WorkoutSet>) => {
    mutateWorkout((workout) => ({
      ...workout,
      exercises: workout.exercises.map((exercise) =>
        exercise.id !== exerciseId
          ? exercise
          : {
              ...exercise,
              sets: exercise.sets.map((set) => (set.id === setId ? { ...set, ...patch } : set)),
            },
      ),
    }))
  }

  const toggleSet = (exercise: WorkoutExercise, set: WorkoutSet) => {
    const completed = !set.completed
    updateSet(exercise.id, set.id, { completed })
    if (completed) {
      if (settings.rest.autoStart) {
        const restSec = exercise.restSec ?? 90
        setRestTotal(restSec)
        setRestEndAt(Date.now() + restSec * 1000)
      }
      if (settings.rest.sound) playBell('round')
      if (settings.rest.vibration) vibrate(80)
    }
  }

  const addSet = (exercise: WorkoutExercise) => {
    const weight = defaultSetWeight(exercise)
    const next = emptySet()
    next.weightKg = weight
    mutateWorkout((workout) => ({
      ...workout,
      exercises: workout.exercises.map((item) =>
        item.id === exercise.id ? { ...item, sets: [...item.sets, next] } : item,
      ),
    }))
  }

  const removeSet = (exercise: WorkoutExercise, setId: string) => {
    mutateWorkout((workout) => ({
      ...workout,
      exercises: workout.exercises.map((item) =>
        item.id !== exercise.id
          ? item
          : { ...item, sets: item.sets.filter((set) => set.id !== setId) },
      ),
    }))
  }

  const removeExercise = (exerciseId: string) => {
    mutateWorkout((workout) => ({
      ...workout,
      exercises: workout.exercises.filter((exercise) => exercise.id !== exerciseId),
    }))
  }

  const finish = async () => {
    if (!state) return
    setConfirm(null)
    const previous = new Map(
      computePersonalRecords(history).map((record) => [record.exerciseId, record.heaviestKg ?? 0]),
    )
    const elapsed = activeElapsedMs(state.startedAtMs, Date.now(), state.pausedAtMs, state.pausedTotalMs)
    const withDuration: WorkoutRecord = {
      ...state.workout,
      durationSec: Math.round(elapsed / 1000),
      bodyweightKg: null,
    }
    const saved = await finishActiveWorkout({ ...state, workout: withDuration })
    const after = computePersonalRecords([...history, saved])
    const improved = after.some(
      (record) =>
        record.heaviestKg !== null && record.heaviestKg > (previous.get(record.exerciseId) ?? 0),
    )
    setState(null)
    setRestEndAt(null)
    if (improved) setNewPr(true)
    navigate('workouts/history')
  }

  const discard = async () => {
    setConfirm(null)
    await clearActiveWorkout()
    setState(null)
    setRestEndAt(null)
    goBack('workouts')
  }

  const exerciseChoices = useMemo(() => {
    const list = query.trim() ? searchExercises({ query }) : EXERCISES.slice(0, 40)
    return list.slice(0, 40)
  }, [query])

  if (state === undefined) {
    return (
      <div className="mx-auto w-full max-w-md px-5 py-10">
        <p className="text-center text-xs font-semibold text-muted">{t.common.loading}</p>
      </div>
    )
  }

  if (state === null) {
    return (
      <div className="mx-auto w-full max-w-md px-5 pb-8">
        <header className="pt-6">
          <button
            type="button"
            onClick={() => goBack('workouts')}
            className="text-[11px] font-bold text-muted"
          >
            ← {t.common.back}
          </button>
          <h1 className="mt-2 text-[26px] font-extrabold tracking-tight">{t.workouts.activeTitle}</h1>
        </header>
        <EmptyState
          icon={<DumbbellIcon className="size-5" />}
          title={t.workouts.activeEmpty}
          body={t.workouts.activeEmptyBody}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button onClick={() => void startWorkout(t.workouts.emptyWorkout)}>
                <PlayIcon className="size-3.5" />
                {t.workouts.emptyWorkout}
              </Button>
              <Button variant="ghost" onClick={() => navigate('workouts/plans')}>
                {t.workouts.choosePlan}
              </Button>
            </div>
          }
        />
      </div>
    )
  }

  const elapsedSec = Math.floor(
    activeElapsedMs(state.startedAtMs, now, state.pausedAtMs, state.pausedTotalMs) / 1000,
  )
  const completedSets = state.workout.exercises.reduce(
    (total, exercise) => total + exercise.sets.filter((set) => set.completed).length,
    0,
  )

  return (
    <div className="mx-auto w-full max-w-md px-5 pb-36">
      <header className="sticky top-0 z-20 -mx-5 border-b border-line bg-bg/90 px-5 pt-safe backdrop-blur-xl">
        <div className="flex items-center justify-between gap-3 py-3">
          <button
            type="button"
            onClick={() => navigate('workouts')}
            className="text-[11px] font-bold text-muted"
          >
            ← {t.common.close}
          </button>
          <div className="flex items-center gap-2">
            <span className="tabular-nums text-lg font-extrabold">{formatClock(elapsedSec)}</span>
            <button
              type="button"
              onClick={() => void (state.pausedAtMs === null ? pause() : resume())}
              aria-label={state.pausedAtMs === null ? t.boxing.pause : t.boxing.resume}
              className="grid size-8 place-items-center rounded-full border border-line text-ink"
            >
              {state.pausedAtMs === null ? (
                <PauseIcon className="size-4" />
              ) : (
                <PlayIcon className="size-4" />
              )}
            </button>
          </div>
        </div>
        <div className="pb-3">
          <input
            value={state.workout.name}
            aria-label={t.workouts.workoutName}
            onChange={(event) => mutateWorkout((workout) => ({ ...workout, name: event.target.value }))}
            className="w-full bg-transparent text-xl font-extrabold tracking-tight text-ink outline-none"
          />
          <p className="mt-0.5 text-[11px] font-semibold text-muted">
            {formatNumber(completedSets)} {t.workouts.completedSets} ·{' '}
            {formatNumber(state.workout.exercises.length)} {t.workouts.exercisesCount}
            {state.pausedAtMs !== null ? ` · ${t.boxing.pause}` : ''}
          </p>
        </div>
        {restEndAt !== null ? (
          <div className="mb-2 flex items-center gap-3 rounded-xl border border-accent/30 bg-accent-soft px-3 py-2">
            <span className="text-[11px] font-bold text-accent">{t.workouts.rest}</span>
            <span className="tabular-nums text-sm font-extrabold text-accent">
              {formatClock(restLeft)}
            </span>
            <div className="h-1 flex-1 overflow-hidden rounded-full bg-accent/20">
              <div
                className="h-full rounded-full bg-accent transition-[width] duration-300"
                style={{ width: `${restTotal > 0 ? (restLeft / restTotal) * 100 : 0}%` }}
              />
            </div>
            <button
              type="button"
              onClick={() => setRestEndAt(null)}
              className="text-[10px] font-bold text-accent"
            >
              {t.workouts.skipRest}
            </button>
          </div>
        ) : null}
      </header>

      {state.workout.exercises.length === 0 ? (
        <EmptyState
          title={t.workouts.emptySession}
          action={<Button onClick={() => setSheet('exercise')}>{t.workouts.addExercise}</Button>}
        />
      ) : null}

      <div className="mt-3 space-y-3">
        {state.workout.exercises.map((exercise) => {
          const previous = previousPerformance(history, exercise.exerciseId)
          const best = bestSet(exercise.sets, exercise.mode)
          return (
            <section key={exercise.id} className="card p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => navigate(`workouts/library/${exercise.exerciseId}`)}
                    className="text-start text-sm font-extrabold leading-tight"
                  >
                    {exercise.name}
                  </button>
                  <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
                    {modeLabel(exercise.mode, t)} · {exercise.sets.length} {t.workouts.sets}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={t.common.delete}
                  onClick={() => removeExercise(exercise.id)}
                  className="grid size-7 place-items-center rounded-full text-muted transition hover:text-danger"
                >
                  <TrashIcon className="size-3.5" />
                </button>
              </div>

              <p className="mt-2 text-[11px] leading-relaxed text-muted">
                {previous
                  ? `${t.workouts.lastTime}: ${previous.bestWeightKg !== null ? `${formatNumber(displayWeight(previous.bestWeightKg, units))}${units === 'imperial' ? ' lb' : ' kg'} × ${previous.bestReps ?? '—'}` : `${previous.sets.length} ${t.workouts.sets}`}`
                  : t.workouts.noPrevious}
                {best && best.completed && exercise.mode === 'weight' && best.weightKg
                  ? ` · ${t.workouts.personalBest} ${formatNumber(displayWeight(best.weightKg, units))}`
                  : ''}
              </p>

              <div className="mt-3 space-y-2">
                <div className="grid grid-cols-[2rem_1fr_1fr_2rem] items-center gap-2 px-0.5 text-[9px] font-bold uppercase tracking-wide text-muted">
                  <span>#</span>
                  <span>{exercise.mode === 'timed' ? t.workouts.time : exercise.mode === 'distance' ? t.workouts.distance : t.workouts.weight}</span>
                  <span>{t.workouts.reps}</span>
                  <span />
                </div>
                {exercise.sets.map((set, index) => (
                  <div
                    key={set.id}
                    className={`grid grid-cols-[2rem_1fr_1fr_2rem] items-center gap-2 rounded-xl px-1 py-1 ${
                      set.completed ? 'bg-accent-soft' : ''
                    }`}
                  >
                    <span className="text-center text-[11px] font-bold text-muted">{index + 1}</span>
                    {exercise.mode === 'timed' || exercise.mode === 'distance' ? (
                      <input
                        type="number"
                        inputMode="decimal"
                        value={set.durationSec ?? ''}
                        placeholder="sec"
                        aria-label={`${t.workouts.time} ${index + 1}`}
                        onChange={(event) =>
                          updateSet(exercise.id, set.id, {
                            durationSec: event.target.value ? Number(event.target.value) : null,
                          })
                        }
                        className="w-full rounded-lg border border-line bg-bg/60 px-2 py-1.5 text-center text-sm font-bold tabular-nums"
                      />
                    ) : (
                      <input
                        type="number"
                        inputMode="decimal"
                        value={
                          set.weightKg === null ? '' : displayWeight(set.weightKg, units)
                        }
                        aria-label={`${t.workouts.weight} ${index + 1}`}
                        onChange={(event) =>
                          updateSet(exercise.id, set.id, {
                            weightKg: event.target.value
                              ? toKg(Number(event.target.value), units)
                              : null,
                          })
                        }
                        className="w-full rounded-lg border border-line bg-bg/60 px-2 py-1.5 text-center text-sm font-bold tabular-nums"
                      />
                    )}
                    <input
                      type="number"
                      inputMode="numeric"
                      value={set.reps ?? ''}
                      aria-label={`${t.workouts.reps} ${index + 1}`}
                      onChange={(event) =>
                        updateSet(exercise.id, set.id, {
                          reps: event.target.value ? Number(event.target.value) : null,
                        })
                      }
                      className="w-full rounded-lg border border-line bg-bg/60 px-2 py-1.5 text-center text-sm font-bold tabular-nums"
                    />
                    <button
                      type="button"
                      aria-label={t.workouts.complete}
                      aria-pressed={set.completed}
                      onClick={() => toggleSet(exercise, set)}
                      className={`grid size-7 place-items-center rounded-full border transition ${
                        set.completed
                          ? 'border-accent bg-accent text-accent-ink'
                          : 'border-line text-muted'
                      }`}
                    >
                      <CheckIcon className="size-3.5" />
                    </button>
                    {exercise.sets.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => removeSet(exercise, set.id)}
                        aria-label={t.workouts.removeSet}
                        className="col-start-4 -mt-1 text-[9px] font-bold text-muted/60"
                      >
                        −
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>

              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => addSet(exercise)}
                  className="flex-1 rounded-xl border border-dashed border-line py-2 text-[11px] font-bold text-muted transition hover:text-ink"
                >
                  + {t.workouts.addSet}
                </button>
                <input
                  value={exercise.notes}
                  aria-label={t.workouts.notes}
                  placeholder={t.workouts.notesPlaceholder}
                  onChange={(event) =>
                    mutateWorkout((workout) => ({
                      ...workout,
                      exercises: workout.exercises.map((item) =>
                        item.id === exercise.id ? { ...item, notes: event.target.value } : item,
                      ),
                    }))
                  }
                  className="flex-1 rounded-xl border border-line bg-bg/60 px-3 py-2 text-[11px]"
                />
              </div>
            </section>
          )
        })}
      </div>

      <div className="mt-3 space-y-2">
        <Button variant="ghost" full onClick={() => setSheet('exercise')}>
          <PlusIcon className="size-3.5" />
          {t.workouts.addExercise}
        </Button>
        <Button full onClick={() => setConfirm('finish')} disabled={completedSets === 0}>
          <CheckIcon className="size-3.5" />
          {t.workouts.finish}
        </Button>
        <button
          type="button"
          onClick={() => setConfirm('discard')}
          className="w-full py-2 text-[11px] font-bold text-muted transition hover:text-danger"
        >
          {t.workouts.discard}
        </button>
      </div>

      <Sheet open={sheet === 'exercise'} title={t.workouts.addExercise} onClose={() => setSheet(null)}>
        <label className="flex items-center gap-2 rounded-xl border border-line bg-bg/60 px-3 py-2">
          <SearchIcon className="size-4 text-muted" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t.workouts.searchExercises}
            className="w-full bg-transparent text-sm outline-none"
          />
        </label>
        <div className="mt-3 space-y-1.5">
          {exerciseChoices.map((exercise) => (
            <button
              key={exercise.id}
              type="button"
              onClick={() => addExercise(exercise)}
              className="flex w-full items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2.5 text-start transition active:scale-[0.99]"
            >
              <span className="min-w-0">
                <span className="block truncate text-xs font-bold">{exercise.name}</span>
                <span className="block truncate text-[10px] text-muted">
                  {exercise.nameEn} · {modeLabel(exercise.mode, t)}
                </span>
              </span>
              <PlusIcon className="size-4 shrink-0 text-accent" />
            </button>
          ))}
          {exerciseChoices.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted">{t.workouts.noResults}</p>
          ) : null}
        </div>
      </Sheet>

      <ConfirmDialog
        open={confirm === 'finish'}
        title={t.workouts.finishConfirm}
        confirmLabel={t.workouts.finish}
        onConfirm={() => void finish()}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm === 'discard'}
        title={t.workouts.discardConfirm}
        confirmLabel={t.workouts.discard}
        danger
        onConfirm={() => void discard()}
        onCancel={() => setConfirm(null)}
      />
      {toast ? <Toast message={toast} onDone={() => setToast(null)} /> : null}
      {newPr ? <Toast message={t.workouts.newRecord} onDone={() => setNewPr(false)} /> : null}
    </div>
  )
}

/** Exposed for the plan screen, which seeds a session from a routine. */
export async function startWorkoutFromExercises(
  name: string,
  exercises: { exerciseId: string; name: string; nameEn: string; mode: LoadMode; sets: number; restSec: number | null }[],
): Promise<void> {
  const workout = createWorkout({
    name,
    exercises: exercises.map((item) => {
      const exercise = exerciseFromLibrary(item.exerciseId, item.name, item.nameEn, item.mode, item.sets)
      exercise.restSec = item.restSec
      return exercise
    }),
  })
  const state: ActiveWorkoutState = {
    id: 'current',
    workout,
    startedAtMs: Date.now(),
    pausedAtMs: null,
    pausedTotalMs: 0,
    updatedAt: new Date().toISOString(),
  }
  await setActiveWorkout(state)
  navigate('workouts/active')
}

export function exerciseModeFor(exerciseId: string): LoadMode {
  return getExercise(exerciseId)?.mode ?? 'weight'
}

export function musclesFor(exerciseId: string) {
  return musclesOf(exerciseId)
}
