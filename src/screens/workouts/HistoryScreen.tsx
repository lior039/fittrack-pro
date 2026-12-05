import { useState } from 'react'
import { useI18n } from '../../i18n/I18nProvider'
import { goBack, navigate } from '../../navigation'
import { Button, ConfirmDialog, EmptyState, ScreenHeader, TabBar, Toast } from '../../components/ui'
import { ChevronDownIcon, DumbbellIcon, TrashIcon } from '../../components/icons'
import { deleteWorkout, listWorkouts } from '../../db/workouts'
import { useAsyncData } from '../../hooks/useAsyncData'
import { workoutTotals } from '../../lib/analysis'
import { displayWeight, formatLongDate, fromDayKey, parseNumberInput } from '../../lib/format'
import { useSettings } from '../../state/SettingsProvider'
import type { WorkoutRecord } from '../../db/types'

export function HistoryScreen() {
  const { t, locale, language, formatNumber } = useI18n()
  const { settings } = useSettings()
  const { data: workouts, reload } = useAsyncData<WorkoutRecord[]>(() => listWorkouts(), [])
  const [expanded, setExpanded] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<WorkoutRecord | null>(null)

  return (
    <div className="mx-auto w-full max-w-md px-5 pb-6">
      <ScreenHeader title={t.workouts.history} back={() => goBack('workouts')} />

      {workouts.length === 0 ? (
        <EmptyState
          icon={<DumbbellIcon className="size-5" />}
          title={t.workouts.noHistory}
          body={t.workouts.noHistoryBody}
          action={<Button onClick={() => navigate('workouts/active')}>{t.workouts.newWorkout}</Button>}
        />
      ) : (
        <div className="mt-4 space-y-2.5">
          {workouts.map((workout) => {
            const totals = workoutTotals(workout)
            const open = expanded === workout.id
            return (
              <div key={workout.id} className="card overflow-hidden">
                <button
                  type="button"
                  onClick={() => setExpanded(open ? null : workout.id)}
                  className="flex w-full items-start justify-between gap-3 p-4 text-start"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold leading-tight">{workout.name}</p>
                    <p className="mt-1 text-[11px] font-semibold text-muted">
                      {formatLongDate(fromDayKey(workout.date), locale)} ·{' '}
                      {formatNumber(totals.completedSets)} {t.workouts.sets} ·{' '}
                      {formatNumber(totals.externalVolume)} kg {t.workouts.volume}
                    </p>
                  </div>
                  <ChevronDownIcon className={`size-4 shrink-0 text-muted transition ${open ? 'rotate-180' : ''}`} />
                </button>
                {open ? (
                  <div className="border-t border-line px-4 py-3">
                    {workout.exercises.map((exercise) => (
                      <div key={exercise.id} className="py-2">
                        <p className="text-xs font-bold">
                          {language === 'en' && exercise.nameEn ? exercise.nameEn : exercise.name}
                        </p>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {exercise.sets
                            .filter((set) => set.completed)
                            .map((set, index) => (
                              <span
                                key={set.id}
                                className="rounded-md bg-elevated px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-muted"
                              >
                                {index + 1}.{' '}
                                {set.weightKg !== null
                                  ? `${formatNumber(displayWeight(set.weightKg, settings.units))}×`
                                  : set.durationSec !== null
                                    ? `${set.durationSec}s `
                                    : ''}
                                {set.reps ?? set.durationSec ?? '—'}
                              </span>
                            ))}
                        </div>
                      </div>
                    ))}
                    {workout.notes ? (
                      <p className="mt-2 whitespace-pre-line text-[11px] leading-relaxed text-muted">
                        {workout.notes}
                      </p>
                    ) : null}
                    <div className="mt-3 flex justify-end">
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(workout)}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-danger"
                      >
                        <TrashIcon className="size-3.5" />
                        {t.workouts.deleteWorkout}
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>
      )}

      <TabBar
        value="history"
        label={t.workouts.title}
        onChange={(value) => navigate(`workouts/${value}`)}
        tabs={[
          { value: 'plans', label: t.workouts.tabPlans },
          { value: 'library', label: t.workouts.tabLibrary },
          { value: 'history', label: t.workouts.tabHistory },
        ]}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title={t.workouts.deleteWorkout}
        confirmLabel={t.common.delete}
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          const target = deleteTarget
          setDeleteTarget(null)
          if (!target) return
          void deleteWorkout(target.id).then(() => {
            reload()
            setToast(t.workouts.workoutDeleted)
          })
        }}
      />
      {toast ? <Toast message={toast} onDone={() => setToast(null)} /> : null}
    </div>
  )
}

/** Not currently rendered; kept for a future per-set edit sheet. */
export const parseSetEdit = parseNumberInput
