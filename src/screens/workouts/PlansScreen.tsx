import { useState } from 'react'
import { useI18n } from '../../i18n/I18nProvider'
import { goBack, navigate } from '../../navigation'
import { Button, ConfirmDialog, EmptyState, ScreenHeader, Sheet, TabBar, Toast } from '../../components/ui'
import { ArrowIcon, PlusIcon, TrashIcon } from '../../components/icons'
import { BUILTIN_ROUTINES } from '../../data/templates'
import { getExercise } from '../../data/exercises'
import { listRoutines, deleteRoutine, saveRoutine } from '../../db/workouts'
import { useAsyncData } from '../../hooks/useAsyncData'
import { createId } from '../../lib/id'
import type { RoutineRecord } from '../../db/types'
import { startWorkoutFromExercises } from './ActiveWorkoutScreen'

export function PlansScreen() {
  const { t, language, formatNumber } = useI18n()
  const { data: custom, reload } = useAsyncData<RoutineRecord[]>(() => listRoutines(), [])
  const [open, setOpen] = useState<RoutineRecord | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<RoutineRecord | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const plans = [...BUILTIN_ROUTINES, ...custom]

  const duplicate = async (routine: RoutineRecord) => {
    const copy: RoutineRecord = {
      ...routine,
      id: createId('routine'),
      name: `${routine.name} (${t.workouts.custom})`,
      builtinKey: null,
      items: routine.items.map((item) => ({ ...item, id: createId('item') })),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    await saveRoutine(copy)
    reload()
    setToast(t.workouts.duplicateDone)
  }

  const start = async (routine: RoutineRecord) => {
    const exercises = routine.items.flatMap((item) => {
      const exercise = getExercise(item.exerciseId)
      if (!exercise) return []
      return [
        {
          exerciseId: exercise.id,
          name: exercise.name,
          nameEn: exercise.nameEn,
          mode: exercise.mode,
          sets: item.sets,
          restSec: item.restSec,
        },
      ]
    })
    setOpen(null)
    await startWorkoutFromExercises(routine.name, exercises)
  }

  return (
    <div className="mx-auto w-full max-w-md px-5 pb-6">
      <ScreenHeader title={t.workouts.plansTitle} subtitle={t.workouts.plansBody} back={() => goBack('workouts')} />

      <div className="mt-3 space-y-2.5">
        {plans.length === 0 ? (
          <EmptyState title={t.workouts.noCustom} body={t.workouts.noCustomBody} />
        ) : null}
        {plans.map((routine) => {
          const builtin = routine.builtinKey !== null
          return (
            <div key={routine.id} className="card p-4">
              <div className="flex items-start justify-between gap-2">
                <button type="button" onClick={() => setOpen(routine)} className="min-w-0 text-start">
                  <p className="text-sm font-extrabold leading-tight">{routine.name}</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted">{routine.description}</p>
                </button>
                <span className={`chip shrink-0 ${builtin ? '' : 'opacity-80'}`}>
                  {builtin ? t.workouts.builtin : t.workouts.custom}
                </span>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2">
                <p className="text-[10px] font-bold uppercase tracking-wide text-muted">
                  {formatNumber(routine.items.length)} {t.workouts.exercisesCount} ·{' '}
                  {formatNumber(routine.daysPerWeek)} {t.workouts.daysPerWeek}
                </p>
                <div className="flex gap-2">
                  {!builtin ? (
                    <button
                      type="button"
                      aria-label={t.workouts.deleteRoutine}
                      onClick={() => setDeleteTarget(routine)}
                      className="grid size-8 place-items-center rounded-full border border-line text-muted"
                    >
                      <TrashIcon className="size-3.5" />
                    </button>
                  ) : null}
                  <Button onClick={() => void start(routine)}>
                    {t.workouts.start}
                    <ArrowIcon className="size-3 rtl:rotate-180" />
                  </Button>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      <Sheet open={open !== null} title={open?.name ?? ''} onClose={() => setOpen(null)}>
        {open ? (
          <div>
            <p className="text-xs leading-relaxed text-muted">{open.description}</p>
            <div className="mt-4 space-y-1.5">
              {open.items.map((item) => {
                const exercise = getExercise(item.exerciseId)
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-line px-3 py-2"
                  >
                    <span className="min-w-0 truncate text-xs font-bold">
                      {exercise ? (language === 'he' ? exercise.name : exercise.nameEn) : item.exerciseId}
                    </span>
                    <span className="shrink-0 text-[10px] font-semibold text-muted tabular-nums">
                      {item.sets} × {item.repsLow}–{item.repsHigh}
                    </span>
                  </div>
                )
              })}
            </div>
            <div className="mt-4 flex gap-2">
              <Button variant="ghost" full onClick={() => void duplicate(open)}>
                <PlusIcon className="size-3.5" />
                {t.workouts.duplicate}
              </Button>
              <Button full onClick={() => void start(open)}>
                {t.workouts.startRoutine}
              </Button>
            </div>
          </div>
        ) : null}
      </Sheet>

      <ConfirmDialog
        open={deleteTarget !== null}
        title={t.workouts.deleteRoutine}
        confirmLabel={t.common.delete}
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) void deleteRoutine(deleteTarget.id).then(reload)
          setDeleteTarget(null)
        }}
      />

      <TabBar
        value="plans"
        label={t.workouts.title}
        onChange={(value) => navigate(`workouts/${value}`)}
        tabs={[
          { value: 'plans', label: t.workouts.tabPlans },
          { value: 'library', label: t.workouts.tabLibrary },
          { value: 'history', label: t.workouts.tabHistory },
        ]}
      />
      {toast ? <Toast message={toast} onDone={() => setToast(null)} /> : null}
    </div>
  )
}
