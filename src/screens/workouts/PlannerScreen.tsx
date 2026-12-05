import { useState } from 'react'
import { useI18n } from '../../i18n/I18nProvider'
import { goBack, navigate, readLocation } from '../../navigation'
import { EmptyState, ScreenHeader, Sheet, Toast } from '../../components/ui'
import { CalendarIcon, PlayIcon, PlusIcon, TrashIcon } from '../../components/icons'
import { useAsyncData } from '../../hooks/useAsyncData'
import { listPlanner, scheduleDay, deletePlannerEntry } from '../../db/planner'
import { listRoutines, listWorkouts } from '../../db/workouts'
import { BUILTIN_ROUTINES } from '../../data/templates'
import { getExercise } from '../../data/exercises'
import { startWorkoutFromExercises } from './ActiveWorkoutScreen'
import { addDays, startOfWeek, toDayKey } from '../../lib/format'
import type { PlannerEntry, RoutineRecord } from '../../db/types'

const weekdayNarrow = (date: Date, locale: string) =>
  new Intl.DateTimeFormat(locale, { weekday: 'narrow' }).format(date)

export function PlannerScreen() {
  const { t, locale, formatNumber, language } = useI18n()
  const { data, reload } = useAsyncData(
    async () => {
      const [entries, custom, workouts] = await Promise.all([
        listPlanner(),
        listRoutines(),
        listWorkouts(),
      ])
      return { entries, custom, workouts }
    },
    { entries: [] as PlannerEntry[], custom: [] as RoutineRecord[], workouts: [] as Awaited<ReturnType<typeof listWorkouts>> },
  )
  const [sheetDay, setSheetDay] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const weekStart = startOfWeek(new Date())
  const days = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index))
  const todayKey = toDayKey(new Date())
  const routines = [...BUILTIN_ROUTINES, ...data.custom]
  const entriesFor = (date: string) => data.entries.filter((entry) => entry.date === date)

  const schedule = async (routine: RoutineRecord | null) => {
    if (!sheetDay) return
    const title = routine
      ? (language === 'he' ? routine.name : routine.name)
      : t.features.planner.free
    await scheduleDay(sheetDay, routine?.id ?? null, title)
    setSheetDay(null)
    setToast(t.features.planner.saved)
    reload()
  }

  const start = async (entry: PlannerEntry) => {
    const routine = routines.find((candidate) => candidate.id === entry.routineId)
    if (!routine) {
      navigate('workouts/active')
      return
    }
    const exercises = routine.items
      .map((item) => {
        const exercise = getExercise(item.exerciseId)
        if (!exercise) return null
        return {
          exerciseId: exercise.id,
          name: language === 'he' ? exercise.name : exercise.nameEn,
          nameEn: exercise.nameEn,
          mode: exercise.mode,
          sets: item.sets,
          restSec: item.restSec,
        }
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
    await startWorkoutFromExercises(routine.name, exercises)
  }

  return (
    <div className="mx-auto w-full max-w-md px-5 pb-8">
      <ScreenHeader
        title={t.features.planner.title}
        subtitle={t.features.planner.subtitle}
        back={() => goBack('workouts')}
        action={
          <button
            type="button"
            onClick={() => setSheetDay(todayKey)}
            className="mt-1 inline-flex items-center gap-1 rounded-full bg-accent px-3 py-2 text-[11px] font-extrabold text-accent-ink"
          >
            <PlusIcon className="size-3.5" />
            {t.features.planner.add}
          </button>
        }
      />

      <div className="mt-5 space-y-2">
        {days.map((day) => {
          const key = toDayKey(day)
          const entries = entriesFor(key)
          const isToday = key === todayKey
          return (
            <section
              key={key}
              className={`card p-3.5 ${isToday ? 'border-accent/40' : ''}`}
              aria-label={`${weekdayNarrow(day, locale)} ${key}`}
            >
              <div className="flex items-center gap-3">
                <span
                  className={`grid size-9 shrink-0 place-items-center rounded-xl text-[13px] font-extrabold ${
                    isToday ? 'bg-accent text-accent-ink' : 'bg-elevated text-muted'
                  }`}
                >
                  {weekdayNarrow(day, locale)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-muted">
                    {isToday ? t.features.planner.today : key.slice(5)}
                  </p>
                  <p className="truncate text-xs font-bold">
                    {entries[0]?.title ?? t.features.planner.empty}
                  </p>
                </div>
                {entries.length === 0 ? (
                  <button
                    type="button"
                    aria-label={t.features.planner.add}
                    onClick={() => setSheetDay(key)}
                    className="grid size-8 place-items-center rounded-full border border-line text-muted"
                  >
                    <PlusIcon className="size-3.5" />
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void start(entries[0] as PlannerEntry)}
                      className="inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-1.5 text-[10px] font-extrabold text-accent-ink"
                    >
                      <PlayIcon className="size-3" />
                      {t.features.planner.start}
                    </button>
                    <button
                      type="button"
                      aria-label={t.features.planner.remove}
                      onClick={() => {
                        void deletePlannerEntry(entries[0]!.id).then(() => {
                          setToast(t.features.planner.removed)
                          reload()
                        })
                      }}
                      className="grid size-8 place-items-center rounded-full border border-line text-danger"
                    >
                      <TrashIcon className="size-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </section>
          )
        })}
      </div>

      {data.entries.length === 0 ? (
        <EmptyState
          icon={<CalendarIcon className="size-5" />}
          title={t.features.planner.empty}
          body={t.features.planner.emptyBody}
        />
      ) : null}

      <p className="mt-4 text-center text-[10px] text-muted">
        {formatNumber(data.entries.filter((entry) => entry.date >= toDayKey(weekStart)).length)}{' '}
        {t.features.planner.count}
      </p>

      <Sheet open={sheetDay !== null} title={t.features.planner.choose} onClose={() => setSheetDay(null)}>
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => void schedule(null)}
            className="card flex w-full items-center gap-2 p-3 text-start text-xs font-bold"
          >
            <PlayIcon className="size-3.5 text-accent" />
            {t.features.planner.free}
          </button>
          {routines.length === 0 ? (
            <p className="text-xs text-muted">{t.features.planner.noRoutines}</p>
          ) : (
            routines.map((routine) => (
              <button
                key={routine.id}
                type="button"
                onClick={() => void schedule(routine)}
                className="card flex w-full items-center justify-between gap-2 p-3 text-start"
              >
                <span className="min-w-0">
                  <span className="block truncate text-xs font-bold">{routine.name}</span>
                  <span className="block text-[10px] text-muted">
                    {formatNumber(routine.items.length)} {t.workouts.exercisesCount} ·{' '}
                    {formatNumber(routine.daysPerWeek)}×
                  </span>
                </span>
                <PlusIcon className="size-3.5 shrink-0 text-accent" />
              </button>
            ))
          )}
        </div>
      </Sheet>

      {toast ? <Toast message={toast} onDone={() => setToast(null)} /> : null}
      <input type="hidden" value={readLocation().segments.join('/')} readOnly />
    </div>
  )
}
