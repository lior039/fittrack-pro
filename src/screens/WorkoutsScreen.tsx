import { navigate } from '../navigation'
import { useI18n } from '../i18n/I18nProvider'
import { useAsyncData } from '../hooks/useAsyncData'
import { getActiveWorkout, listWorkouts } from '../db/workouts'
import { startWorkoutFromExercises } from './workouts/ActiveWorkoutScreen'
import { workoutTotals } from '../lib/analysis'
import { startOfWeek, toDayKey } from '../lib/format'
import { BUILTIN_ROUTINES } from '../data/templates'
import { EXERCISE_COUNT } from '../data/exercises'
import { ArrowIcon, CalendarIcon, DumbbellIcon, ListIcon, PlayIcon, TimerIcon } from '../components/icons'
import type { ActiveWorkoutState, WorkoutRecord } from '../db/types'

export function WorkoutsScreen() {
  const { t, formatNumber } = useI18n()

  const { data } = useAsyncData<{ active: ActiveWorkoutState | null; workouts: WorkoutRecord[] }>(
    async () => ({ active: await getActiveWorkout(), workouts: await listWorkouts() }),
    { active: null, workouts: [] },
  )

  const weekStart = toDayKey(startOfWeek(new Date()))
  const weekWorkouts = data.workouts.filter((workout) => workout.date >= weekStart)
  const weekVolume = weekWorkouts.reduce((total, workout) => total + workoutTotals(workout).externalVolume, 0)
  const weekSets = weekWorkouts.reduce((total, workout) => total + workoutTotals(workout).completedSets, 0)

  return (
    <div className="mx-auto w-full max-w-md px-5 pb-6">
      <header className="pt-8">
        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">{t.workouts.title}</h1>
        <p className="mt-1 text-sm text-muted">{t.workouts.subtitle}</p>
      </header>

      {data.active ? (
        <button
          type="button"
          onClick={() => navigate('workouts/active')}
          className="card mt-5 flex w-full items-center gap-3 border-accent/40 p-4 text-start"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-accent-ink">
            <PlayIcon className="size-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[10px] font-bold uppercase tracking-wide text-accent">
              {t.workouts.activeTitle}
            </span>
            <span className="block truncate text-sm font-extrabold">{data.active.workout.name}</span>
            <span className="block text-[11px] text-muted">
              {formatNumber(data.active.workout.exercises.length)} {t.workouts.exercisesCount}
            </span>
          </span>
          <ArrowIcon className="size-4 shrink-0 text-accent rtl:rotate-180" />
        </button>
      ) : null}

      <div className="mt-4 grid grid-cols-3 gap-2.5">
        <MiniStat value={formatNumber(weekWorkouts.length)} label={t.dashboard.workoutsWeek} />
        <MiniStat value={formatNumber(weekSets)} label={t.workouts.sets} />
        <MiniStat value={formatNumber(weekVolume)} label={`${t.workouts.volume} kg`} />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <ActionCard
          icon={<PlayIcon className="size-4" />}
          title={t.workouts.newWorkout}
          body={t.workouts.emptyWorkoutHint}
          onClick={() => navigate('workouts/active')}
          accent
        />
        <ActionCard
          icon={<ListIcon className="size-4" />}
          title={t.workouts.plansTitle}
          body={`${formatNumber(BUILTIN_ROUTINES.length)} ${t.workouts.tabPlans}`}
          onClick={() => navigate('workouts/plans')}
        />
        <ActionCard
          icon={<DumbbellIcon className="size-4" />}
          title={t.workouts.libraryTitle}
          body={`${formatNumber(EXERCISE_COUNT)} ${t.workouts.exercisesCount}`}
          onClick={() => navigate('workouts/library')}
        />
        <ActionCard
          icon={<TimerIcon className="size-4" />}
          title={t.boxing.title}
          body={t.boxing.subtitle}
          onClick={() => navigate('workouts/boxing')}
        />
      </div>

      <button
        type="button"
        onClick={() => navigate('workouts/fight')}
        className="card mt-2.5 flex w-full items-center gap-3 border-accent/40 p-3.5 text-start"
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent text-accent-ink">
          <TimerIcon className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold">{t.features.fight.title}</span>
          <span className="block text-xs text-muted">{t.features.fight.subtitle}</span>
        </span>
      </button>

      <button
        type="button"
        onClick={() => navigate('workouts/planner')}
        className="card mt-2.5 flex w-full items-center gap-3 p-3.5 text-start"
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-elevated text-accent">
          <CalendarIcon className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-bold">{t.features.planner.title}</span>
          <span className="block truncate text-[10px] text-muted">{t.features.planner.subtitle}</span>
        </span>
        <ArrowIcon className="size-4 shrink-0 text-muted rtl:rotate-180" />
      </button>

      <section className="mt-5">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-[11px] font-bold uppercase tracking-wide text-muted">
            {t.workouts.history}
          </h2>
          <button
            type="button"
            onClick={() => navigate('workouts/history')}
            className="text-[11px] font-bold text-accent"
          >
            {t.common.all}
          </button>
        </div>
        {data.workouts.length === 0 ? (
          <p className="card mt-2 p-4 text-xs leading-relaxed text-muted">{t.workouts.noHistoryBody}</p>
        ) : (
          <div className="mt-2 space-y-1.5">
            {data.workouts.slice(0, 3).map((workout) => (
              <button
                key={workout.id}
                type="button"
                onClick={() => navigate('workouts/history')}
                className="card flex w-full items-center justify-between gap-2 p-3 text-start"
              >
                <span className="min-w-0">
                  <span className="block truncate text-xs font-bold">{workout.name}</span>
                  <span className="block text-[10px] text-muted">{workout.date}</span>
                </span>
                <span className="shrink-0 text-[10px] font-semibold text-muted tabular-nums">
                  {formatNumber(workoutTotals(workout).completedSets)} {t.workouts.sets}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="mt-5 rounded-2xl border border-dashed border-line p-4">
        <p className="text-[11px] leading-relaxed text-muted">{t.workouts.noCustomBody}</p>
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={() => navigate('workouts/plans')}
            className="rounded-full bg-accent-soft px-3 py-1.5 text-[11px] font-bold text-accent"
          >
            {t.workouts.tabPlans}
          </button>
          <button
            type="button"
            onClick={() => void startWorkoutFromExercises(t.workouts.emptyWorkout, [])}
            className="rounded-full border border-line px-3 py-1.5 text-[11px] font-bold text-ink"
          >
            {t.workouts.emptyWorkout}
          </button>
        </div>
      </section>
    </div>
  )
}

function MiniStat({ value, label }: { value: string; label: string }) {
  return (
    <div className="card p-3 text-center">
      <p className="text-lg font-extrabold tabular-nums">{value}</p>
      <p className="mt-0.5 text-[10px] font-semibold leading-tight text-muted">{label}</p>
    </div>
  )
}

function ActionCard({
  icon,
  title,
  body,
  onClick,
  accent,
}: {
  icon: React.ReactNode
  title: string
  body: string
  onClick: () => void
  accent?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-col items-start gap-2 rounded-2xl border p-3.5 text-start transition active:scale-[0.98] ${
        accent ? 'border-accent/40 bg-accent-soft' : 'border-line bg-surface'
      }`}
    >
      <span
        className={`grid size-9 place-items-center rounded-xl ${
          accent ? 'bg-accent text-accent-ink' : 'bg-elevated text-accent'
        }`}
      >
        {icon}
      </span>
      <span className="text-xs font-bold leading-tight">{title}</span>
      <span className="line-clamp-2 text-[10px] leading-snug text-muted">{body}</span>
    </button>
  )
}
