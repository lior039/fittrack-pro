import { useMemo, useState } from 'react'
import { useI18n } from '../i18n/I18nProvider'
import { useSettings } from '../state/SettingsProvider'
import { Button, EmptyState, NumberField, ProgressBar, TabBar, Toast } from '../components/ui'
import { ChartIcon, FootstepsIcon, MoonIcon, ScaleIcon, TargetIcon, TimerIcon } from '../components/icons'
import { navigate } from '../navigation'
import { useAsyncData } from '../hooks/useAsyncData'
import { listActivity, listMeasurements, listSteps, listWeights, setSteps, setWeight, addActivity, saveMeasurement } from '../db/body'
import { listWorkouts } from '../db/workouts'
import { listAllDiary } from '../db/nutrition'
import {
  computePersonalRecords,
  lastWorkout,
  nutritionAverage,
  stepsSummary,
  weeklySetsByMuscle,
  weightTrend,
  workoutDaysInRange,
} from '../lib/analysis'
import { musclesOf, MUSCLES } from '../data/exercises'
import { addDays, displayLength, displayWeight, fromDayKey, parseNumberInput, toDayKey } from '../lib/format'
import type { ActivityRecord, ActivityType, MeasurementRecord } from '../db/types'

type Tab = 'weight' | 'steps' | 'activity' | 'records'

export function ProgressScreen() {
  const { t, formatNumber, locale } = useI18n()
  const { settings } = useSettings()
  const [tab, setTab] = useState<Tab>('weight')
  const [toast, setToast] = useState<string | null>(null)

  const { data, reload } = useAsyncData(
    async () => {
      const [weights, steps, activity, workouts, diary, measurements] = await Promise.all([
        listWeights(),
        listSteps(),
        listActivity(),
        listWorkouts(),
        listAllDiary(),
        listMeasurements(),
      ])
      return { weights, steps, activity, workouts, diary, measurements }
    },
    {
      weights: [] as Awaited<ReturnType<typeof listWeights>>,
      steps: [] as Awaited<ReturnType<typeof listSteps>>,
      activity: [] as Awaited<ReturnType<typeof listActivity>>,
      workouts: [] as Awaited<ReturnType<typeof listWorkouts>>,
      diary: [] as Awaited<ReturnType<typeof listAllDiary>>,
      measurements: [] as Awaited<ReturnType<typeof listMeasurements>>,
    },
  )

  const trend = useMemo(() => weightTrend(data.weights), [data.weights])
  const steps = useMemo(() => stepsSummary(data.steps), [data.steps])
  const records = useMemo(() => computePersonalRecords(data.workouts), [data.workouts])
  const last = lastWorkout(data.workouts)
  const weekly = useMemo(
    () => weeklySetsByMuscle(data.workouts, musclesOf, toDayKey(addDays(new Date(), -6)), toDayKey(new Date())),
    [data.workouts],
  )
  const nutrition = useMemo(() => nutritionAverage(data.diary, 7), [data.diary])
  const workouts30 = workoutDaysInRange(
    data.workouts,
    toDayKey(addDays(new Date(), -29)),
    toDayKey(new Date()),
  )
  const units = settings.units

  return (
    <div className="mx-auto w-full max-w-md px-5 pb-6">
      <header className="pt-8">
        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">{t.progress.title}</h1>
        <p className="mt-1 text-sm text-muted">{t.progress.subtitle}</p>
      </header>

      <TabBar
        value={tab}
        label={t.progress.title}
        onChange={setTab}
        tabs={[
          { value: 'weight', label: t.progress.tabWeight },
          { value: 'steps', label: t.progress.tabSteps },
          { value: 'activity', label: t.progress.tabActivity },
          { value: 'records', label: t.progress.tabRecords },
        ]}
      />

      <button
        type="button"
        onClick={() => navigate('progress/recovery')}
        className="card mt-3 flex w-full items-center gap-3 p-3.5 text-start"
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-elevated text-accent">
          <MoonIcon className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-bold">{t.features.recovery.title}</span>
          <span className="block truncate text-[10px] text-muted">{t.features.recovery.subtitle}</span>
        </span>
        <span aria-hidden="true" className="text-muted rtl:rotate-180">→</span>
      </button>

      {tab === 'weight' ? (
        <WeightPanel
          key={`w-${data.weights.length}`}
          onSaved={() => {
            reload()
            setToast(t.progress.weightSaved)
          }}
          measurements={data.measurements}
          onMeasurementSaved={() => {
            reload()
            setToast(t.progress.measurementSaved)
          }}
        />
      ) : null}

      {tab === 'steps' ? (
        <section className="mt-3 space-y-3">
          <StepsInput
            onSaved={() => {
              reload()
              setToast(t.progress.stepsSaved)
            }}
          />
          <div className="grid grid-cols-3 gap-2">
            <Stat value={formatNumber(steps.today)} label={t.progress.stepsToday} />
            <Stat value={formatNumber(steps.week)} label={t.progress.weekTotal} />
            <Stat value={steps.weekAverage === null ? '—' : formatNumber(steps.weekAverage)} label={t.progress.weekAverage} />
          </div>
          <div className="card p-4">
            <p className="text-[11px] font-bold uppercase tracking-wide text-muted">{t.progress.steps}</p>
            {steps.series.length === 0 ? (
              <EmptyState icon={<FootstepsIcon className="size-5" />} title={t.progress.noSteps} body={t.progress.noStepsBody} />
            ) : (
              <Bars
                values={steps.series.slice(-14).map((entry) => entry.steps)}
                label={(index) => steps.series.slice(-14)[index]?.date.slice(5) ?? ''}
              />
            )}
            <p className="mt-2 text-[10px] text-muted">
              {t.progress.monthAverage}:{' '}
              {steps.monthAverage === null ? '—' : formatNumber(steps.monthAverage)}
              {steps.best ? ` · ${t.progress.bestDay}: ${formatNumber(steps.best.steps)}` : ''}
            </p>
          </div>
        </section>
      ) : null}

      {tab === 'activity' ? (
        <ActivityPanel
          records={data.activity}
          onSaved={() => {
            reload()
            setToast(t.progress.activitySaved)
          }}
        />
      ) : null}

      {tab === 'records' ? (
        <section className="mt-3 space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <Stat value={formatNumber(workouts30.length)} label={t.progress.workoutsLast30} />
            <Stat
              value={data.workouts.length === 0 ? '—' : formatNumber(Math.round((data.workouts.length / 4) * 10) / 10)}
              label={t.progress.avgPerWeek}
            />
            <Stat value={formatNumber(records.length)} label={t.progress.records} />
          </div>

          {weekly.length > 0 ? (
            <div className="card p-4">
              <p className="text-[11px] font-bold uppercase tracking-wide text-muted">
                {t.progress.weeklySets}
              </p>
              <div className="mt-3 space-y-2">
                {weekly.map((entry) => {
                  const muscle = MUSCLES.find((item) => item.id === entry.muscle)
                  const max = Math.max(...weekly.map((item) => item.sets))
                  return (
                    <div key={entry.muscle}>
                      <div className="flex justify-between text-[10px] font-semibold">
                        <span>{muscle ? (settings.language === 'he' ? muscle.he : muscle.en) : entry.muscle}</span>
                        <span className="tabular-nums text-muted">{formatNumber(entry.sets)}</span>
                      </div>
                      <div className="mt-1">
                        <ProgressBar ratio={entry.sets / max} />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          ) : (
            <p className="card p-4 text-xs text-muted">{t.progress.noSets}</p>
          )}

          {records.length === 0 ? (
            <EmptyState icon={<TargetIcon className="size-5" />} title={t.progress.noRecords} body={t.progress.noRecordsBody} />
          ) : (
            <div className="space-y-2">
              {records.map((record) => (
                <div key={record.exerciseId} className="card p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold">{record.name}</p>
                    <span className="text-[10px] text-muted">{record.date}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {record.heaviestKg !== null ? (
                      <span className="chip">
                        {t.progress.heaviest}: {formatNumber(displayWeight(record.heaviestKg, units))}
                        {record.heaviestReps !== null ? ` × ${record.heaviestReps}` : ''}
                      </span>
                    ) : null}
                    {record.oneRepMax !== null ? (
                      <span className="chip">
                        {t.progress.oneRepMax}: {formatNumber(displayWeight(record.oneRepMax, units))}
                      </span>
                    ) : null}
                    {record.mostReps !== null ? (
                      <span className="chip">{t.progress.mostReps}: {record.mostReps}</span>
                    ) : null}
                    <span className="chip">
                      {t.progress.sessions}: {record.sessions}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="card p-4">
            <p className="text-[11px] font-bold uppercase tracking-wide text-muted">
              {t.progress.nutritionAverage}
            </p>
            {nutrition.loggedDays === 0 ? (
              <p className="mt-2 text-xs text-muted">{t.progress.noNutrition}</p>
            ) : (
              <div className="mt-2 grid grid-cols-4 gap-1.5">
                {[
                  { label: t.common.kcal, value: nutrition.kcal },
                  { label: t.nutrition.protein, value: nutrition.protein },
                  { label: t.nutrition.carbs, value: nutrition.carbs },
                  { label: t.nutrition.fat, value: nutrition.fat },
                ].map((item) => (
                  <div key={item.label} className="rounded-lg bg-elevated p-2 text-center">
                    <p className="text-[9px] uppercase text-muted">{item.label}</p>
                    <p className="text-xs font-extrabold tabular-nums">
                      {item.value === null ? '—' : formatNumber(item.value)}
                    </p>
                  </div>
                ))}
              </div>
            )}
            <p className="mt-2 text-[10px] text-muted">
              {t.progress.loggedDays}: {formatNumber(nutrition.loggedDays)}
              {last ? ` · ${t.workouts.lastTime}: ${last.date}` : ''}
            </p>
          </div>
        </section>
      ) : null}

      {trend.points.length > 0 && tab === 'weight' ? (
        <p className="mt-3 text-center text-[10px] text-muted">
          {locale} · {formatNumber(trend.points.length)} {t.common.days}
        </p>
      ) : null}

      {toast ? <Toast message={toast} onDone={() => setToast(null)} /> : null}
    </div>
  )
}

function WeightPanel({
  onSaved,
  onMeasurementSaved,
  measurements,
}: {
  onSaved: () => void
  onMeasurementSaved: () => void
  measurements: MeasurementRecord[]
}) {
  const { t, formatNumber } = useI18n()
  const { settings } = useSettings()
  const units = settings.units
  const { data: weights, reload } = useAsyncData(() => listWeights(), [] as Awaited<ReturnType<typeof listWeights>>)
  const trend = useMemo(() => weightTrend(weights), [weights])
  const [weightInput, setWeightInput] = useState<number | null>(null)
  const [waist, setWaist] = useState<number | null>(null)
  const [chest, setChest] = useState<number | null>(null)
  const [arm, setArm] = useState<number | null>(null)
  const [thigh, setThigh] = useState<number | null>(null)
  const [bodyFat, setBodyFat] = useState<number | null>(null)

  const latestMeasurement = measurements.at(-1)

  const saveWeight = async () => {
    if (weightInput === null) return
    const kg = units === 'imperial' ? weightInput / 2.2046226218 : weightInput
    await setWeight(toDayKey(new Date()), Math.round(kg * 10) / 10)
    setWeightInput(null)
    reload()
    onSaved()
  }

  const saveMeasure = async () => {
    const toCm = (value: number | null) =>
      value === null ? null : units === 'imperial' ? Math.round((value / 0.3937007874) * 10) / 10 : value
    const record: MeasurementRecord = {
      id: toDayKey(new Date()),
      date: toDayKey(new Date()),
      weightKg: null,
      waistCm: toCm(waist),
      chestCm: toCm(chest),
      armCm: toCm(arm),
      thighCm: toCm(thigh),
      bodyFatPct: bodyFat,
    }
    await saveMeasurement(record)
    setWaist(null)
    setChest(null)
    setArm(null)
    setThigh(null)
    setBodyFat(null)
    onMeasurementSaved()
  }

  return (
    <section className="mt-3 space-y-3">
      <div className="card p-4">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wide text-muted">{t.progress.weight}</p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums">
              {trend.latest ? formatNumber(displayWeight(trend.latest.kg, units)) : '—'}
              <span className="text-xs font-medium text-muted"> {units === 'imperial' ? 'lb' : t.common.kg}</span>
            </p>
          </div>
          <span className="grid size-9 place-items-center rounded-xl bg-accent-soft text-accent">
            <ScaleIcon className="size-4" />
          </span>
        </div>
        {trend.points.length > 0 ? (
          <Line points={trend.points.map((point) => point.kg)} />
        ) : (
          <p className="mt-2 text-[11px] text-muted">{t.progress.noWeightBody}</p>
        )}
        <div className="mt-2 flex gap-2 text-[10px] font-semibold text-muted">
          <span>
            {t.progress.weightTrend7}:{' '}
            {trend.change7 === null ? '—' : `${trend.change7 > 0 ? '+' : ''}${formatNumber(trend.change7)}`}
          </span>
          <span>
            {t.progress.weightTrend30}:{' '}
            {trend.change30 === null ? '—' : `${trend.change30 > 0 ? '+' : ''}${formatNumber(trend.change30)}`}
          </span>
        </div>
      </div>

      <div className="card p-4">
        <div className="grid grid-cols-[1fr_auto] items-end gap-2">
          <NumberField
            label={`${t.progress.addWeight} (${units === 'imperial' ? 'lb' : 'kg'})`}
            value={weightInput}
            min={0}
            step={0.1}
            onChange={setWeightInput}
          />
          <Button onClick={() => void saveWeight()}>{t.common.save}</Button>
        </div>
      </div>

      <div className="card p-4">
        <p className="text-[11px] font-bold uppercase tracking-wide text-muted">{t.progress.measurements}</p>
        <p className="mt-1 text-[10px] text-muted">
          {latestMeasurement ? latestMeasurement.date : '—'}
        </p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <NumberField label={`${t.progress.waist} (${units === 'imperial' ? 'in' : 'cm'})`} value={waist} min={0} onChange={setWaist} />
          <NumberField label={`${t.progress.chest} (${units === 'imperial' ? 'in' : 'cm'})`} value={chest} min={0} onChange={setChest} />
          <NumberField label={`${t.progress.arm} (${units === 'imperial' ? 'in' : 'cm'})`} value={arm} min={0} onChange={setArm} />
          <NumberField label={`${t.progress.thigh} (${units === 'imperial' ? 'in' : 'cm'})`} value={thigh} min={0} onChange={setThigh} />
          <NumberField label={`${t.progress.bodyFat} (%)`} value={bodyFat} min={0} max={70} onChange={setBodyFat} />
        </div>
        {latestMeasurement ? (
          <p className="mt-2 text-[10px] text-muted tabular-nums">
            {[
              latestMeasurement.waistCm !== null ? `${t.progress.waist} ${formatNumber(displayLength(latestMeasurement.waistCm, units))}` : '',
              latestMeasurement.chestCm !== null ? `${t.progress.chest} ${formatNumber(displayLength(latestMeasurement.chestCm, units))}` : '',
              latestMeasurement.armCm !== null ? `${t.progress.arm} ${formatNumber(displayLength(latestMeasurement.armCm, units))}` : '',
              latestMeasurement.bodyFatPct !== null ? `${t.progress.bodyFat} ${latestMeasurement.bodyFatPct}%` : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        ) : null}
        <Button variant="ghost" full onClick={() => void saveMeasure()}>
          {t.progress.saveMeasurement}
        </Button>
      </div>
    </section>
  )
}

function StepsInput({ onSaved }: { onSaved: () => void }) {
  const { t } = useI18n()
  const [value, setValue] = useState<number | null>(null)
  return (
    <div className="card p-4">
      <div className="grid grid-cols-[1fr_auto] items-end gap-2">
        <NumberField label={t.progress.addSteps} value={value} min={0} max={100000} onChange={setValue} />
        <Button
          onClick={() => {
            if (value === null) return
            void setSteps(toDayKey(new Date()), value).then(() => {
              setValue(null)
              onSaved()
            })
          }}
        >
          {t.common.save}
        </Button>
      </div>
    </div>
  )
}

const ACTIVITY_TYPES: ActivityType[] = [
  'basketball',
  'football',
  'walking',
  'running',
  'cycling',
  'boxing',
  'strength',
  'custom',
]

export function activityLabel(type: ActivityType, t: ReturnType<typeof useI18n>['t']): string {
  const map: Record<ActivityType, string> = {
    basketball: t.progress.basketball,
    football: t.progress.football,
    walking: t.progress.walking,
    running: t.progress.running,
    cycling: t.progress.cycling,
    boxing: t.progress.boxingActivity,
    strength: t.progress.strength,
    custom: t.progress.otherActivity,
  }
  return map[type]
}

function ActivityPanel({ records, onSaved }: { records: ActivityRecord[]; onSaved: () => void }) {
  const { t } = useI18n()
  const [type, setType] = useState<ActivityType>('walking')
  const [minutes, setMinutes] = useState<number | null>(30)
  const [intensity, setIntensity] = useState<ActivityRecord['intensity']>('moderate')
  const [name, setName] = useState('')
  const [kcal, setKcal] = useState<number | null>(null)

  const save = async () => {
    if (minutes === null || minutes <= 0) return
    await addActivity({
      date: toDayKey(new Date()),
      type,
      customName: type === 'custom' ? name : '',
      minutes,
      intensity,
      distanceKm: null,
      notes: '',
      kcalEstimate: kcal,
    })
    setMinutes(30)
    setKcal(null)
    setName('')
    onSaved()
  }

  return (
    <section className="mt-3 space-y-3">
      <div className="card p-4">
        <p className="text-[11px] font-bold uppercase tracking-wide text-muted">{t.progress.addActivity}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {ACTIVITY_TYPES.map((entry) => (
            <button
              key={entry}
              type="button"
              onClick={() => setType(entry)}
              className={`rounded-full border px-3 py-1 text-[11px] font-bold ${
                type === entry ? 'border-accent bg-accent text-accent-ink' : 'border-line text-muted'
              }`}
            >
              {activityLabel(entry, t)}
            </button>
          ))}
        </div>
        {type === 'custom' ? (
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={t.progress.activityName}
            className="mt-2 w-full rounded-xl border border-line bg-bg/60 px-3 py-2 text-sm"
          />
        ) : null}
        <div className="mt-2 grid grid-cols-2 gap-2">
          <NumberField label={t.progress.minutes} value={minutes} min={1} max={600} onChange={setMinutes} />
          <NumberField label={t.progress.kcalEstimate} value={kcal} min={0} max={5000} onChange={setKcal} />
        </div>
        <div className="mt-2 flex gap-1.5">
          {(['light', 'moderate', 'vigorous'] as const).map((entry) => (
            <button
              key={entry}
              type="button"
              onClick={() => setIntensity(entry)}
              className={`flex-1 rounded-lg border px-2 py-1 text-[11px] font-bold ${
                intensity === entry ? 'border-accent bg-accent-soft text-accent' : 'border-line text-muted'
              }`}
            >
              {t.progress[entry]}
            </button>
          ))}
        </div>
        <p className="mt-2 text-[10px] text-muted">{t.progress.kcalEstimateHint}</p>
        <Button full onClick={() => void save()}>
          {t.common.save}
        </Button>
      </div>

      {records.length === 0 ? (
        <EmptyState icon={<TimerIcon className="size-5" />} title={t.progress.noActivity} />
      ) : (
        <div className="space-y-1.5">
          {records.slice(0, 20).map((record) => (
            <div key={record.id} className="card flex items-center justify-between gap-2 p-3">
              <div>
                <p className="text-xs font-bold">
                  {record.type === 'custom' && record.customName
                    ? record.customName
                    : activityLabel(record.type, t)}
                </p>
                <p className="text-[10px] text-muted">
                  {record.date} · {record.minutes} {t.common.min} · {t.progress[record.intensity]}
                </p>
              </div>
              {record.kcalEstimate !== null ? (
                <span className="text-[10px] font-semibold text-muted tabular-nums">
                  ≈ {record.kcalEstimate} {t.common.kcal}
                </span>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="card p-3 text-center">
      <p className="text-base font-extrabold tabular-nums">{value}</p>
      <p className="mt-0.5 text-[9px] font-semibold leading-tight text-muted">{label}</p>
    </div>
  )
}

function Line({ points }: { points: number[] }) {
  if (points.length === 0) return null
  const min = Math.min(...points)
  const max = Math.max(...points)
  const span = max - min || 1
  const path = points
    .map((value, index) => {
      const x = (index / Math.max(1, points.length - 1)) * 100
      const y = 30 - ((value - min) / span) * 26
      return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')
  return (
    <svg viewBox="0 0 100 32" className="mt-2 h-16 w-full" preserveAspectRatio="none" aria-hidden="true">
      <path d={path} fill="none" stroke="var(--app-accent)" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

function Bars({ values, label }: { values: number[]; label: (index: number) => string }) {
  const max = Math.max(1, ...values)
  return (
    <div className="mt-3 flex h-24 items-end gap-1">
      {values.map((value, index) => (
        <div key={index} className="flex flex-1 flex-col items-center gap-1">
          <div
            className="w-full rounded-t bg-accent/70"
            style={{ height: `${Math.max(2, (value / max) * 80)}px` }}
            title={`${label(index)}: ${new Intl.NumberFormat('he-IL').format(value)}`}
          />
        </div>
      ))}
    </div>
  )
}

/** Kept for callers that need a parsed input; avoids duplication in future editors. */
export const parseProgressInput = parseNumberInput
export const progressDateFromKey = fromDayKey
export { ChartIcon }
