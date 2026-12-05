import { useState } from 'react'
import { useI18n } from '../../i18n/I18nProvider'
import { goBack } from '../../navigation'
import { Button, EmptyState, ScreenHeader, Toast, Toggle } from '../../components/ui'
import { MoonIcon } from '../../components/icons'
import { useAsyncData } from '../../hooks/useAsyncData'
import { listRecovery, saveRecovery } from '../../db/recovery'
import { recoveryScore } from '../../lib/coach'
import { formatShortDate, toDayKey } from '../../lib/format'

function Scale({
  label,
  value,
  onChange,
}: {
  label: string
  value: number | null
  onChange: (value: number | null) => void
}) {
  return (
    <div>
      <p className="text-[11px] font-bold uppercase tracking-wide text-muted">{label}</p>
      <div className="mt-1.5 flex gap-1.5" role="group" aria-label={label}>
        {[1, 2, 3, 4, 5].map((score) => (
          <button
            key={score}
            type="button"
            aria-pressed={value === score}
            onClick={() => onChange(value === score ? null : score)}
            className={`flex-1 rounded-lg border py-2 text-xs font-extrabold tabular-nums transition ${
              value === score
                ? 'border-accent bg-accent text-accent-ink'
                : 'border-line bg-elevated text-muted'
            }`}
          >
            {score}
          </button>
        ))}
      </div>
    </div>
  )
}

export function RecoveryScreen() {
  const { t, locale, formatNumber } = useI18n()
  const today = toDayKey(new Date())
  const { data, reload } = useAsyncData(() => listRecovery(), [])
  const existing = data.find((entry) => entry.date === today)

  const [sleep, setSleep] = useState<number | null>(existing?.sleepHours ?? null)
  const [energy, setEnergy] = useState<number | null>(existing?.energy ?? null)
  const [soreness, setSoreness] = useState<number | null>(existing?.soreness ?? null)
  const [stress, setStress] = useState<number | null>(existing?.stress ?? null)
  const [restDay, setRestDay] = useState(existing?.restDay ?? false)
  const [water, setWater] = useState<number | null>(existing?.waterMl ?? null)
  const [toast, setToast] = useState<string | null>(null)

  const last7 = data.slice(0, 7)
  const avg = (pick: (entry: (typeof last7)[number]) => number | null): number | null => {
    const values = last7.map(pick).filter((value): value is number => value !== null)
    if (values.length === 0) return null
    return values.reduce((sum, value) => sum + value, 0) / values.length
  }
  const score = recoveryScore({ sleepHours: sleep, energy, soreness, stress })
  const averageScore = (() => {
    const scores = last7
      .map((entry) => recoveryScore(entry))
      .filter((value): value is number => value !== null)
    if (scores.length === 0) return null
    return Math.round(scores.reduce((sum, value) => sum + value, 0) / scores.length)
  })()

  const save = async () => {
    await saveRecovery({
      date: today,
      sleepHours: sleep,
      energy,
      soreness,
      stress,
      restDay,
      waterMl: water,
    })
    setToast(t.progress.recoverySaved)
    reload()
  }

  return (
    <div className="mx-auto w-full max-w-md px-5 pb-8">
      <ScreenHeader
        title={t.features.recovery.title}
        subtitle={t.features.recovery.subtitle}
        back={() => goBack('progress')}
      />

      {score !== null || averageScore !== null ? (
        <section className="card mt-4 p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted">
                {t.features.recovery.readiness}
              </p>
              <p className="mt-1 text-3xl font-extrabold tabular-nums">
                {score ?? averageScore}
                <span className="text-sm text-muted">/100</span>
              </p>
            </div>
            <span className="grid size-12 place-items-center rounded-2xl bg-accent-soft text-accent">
              <MoonIcon className="size-6" />
            </span>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line">
            <div
              className="h-full rounded-full bg-accent transition-[width] duration-700"
              style={{ width: `${score ?? averageScore}%` }}
            />
          </div>
          <p className="mt-2.5 text-[10px] leading-relaxed text-muted">{t.features.recovery.hint}</p>
        </section>
      ) : null}

      <section className="card mt-3 space-y-4 p-4">
        <label className="block">
          <span className="text-[11px] font-bold uppercase tracking-wide text-muted">
            {t.progress.sleep}
          </span>
          <input
            type="number"
            inputMode="decimal"
            min={0}
            max={16}
            step={0.5}
            value={sleep ?? ''}
            onChange={(event) => {
              const raw = event.target.value.trim()
              setSleep(raw ? Number(raw) : null)
            }}
            className="mt-1 w-full rounded-xl border border-line bg-bg/60 px-3 py-2.5 text-sm font-semibold tabular-nums"
          />
        </label>
        <p className="text-[10px] text-muted">{t.features.recovery.scaleHint}</p>
        <Scale label={t.progress.energy} value={energy} onChange={setEnergy} />
        <Scale label={t.progress.soreness} value={soreness} onChange={setSoreness} />
        <Scale label={t.progress.stress} value={stress} onChange={setStress} />
        <label className="block">
          <span className="text-[11px] font-bold uppercase tracking-wide text-muted">
            {t.progress.water}
          </span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            value={water ?? ''}
            onChange={(event) => {
              const raw = event.target.value.trim()
              setWater(raw ? Number(raw) : null)
            }}
            className="mt-1 w-full rounded-xl border border-line bg-bg/60 px-3 py-2.5 text-sm font-semibold tabular-nums"
          />
        </label>
        <Toggle label={t.progress.restDay} checked={restDay} onChange={setRestDay} />
        <Button full onClick={() => void save()}>
          {t.progress.saveRecovery}
        </Button>
      </section>

      {last7.length === 0 ? (
        <EmptyState
          icon={<MoonIcon className="size-5" />}
          title={t.features.recovery.noData}
          body={t.features.recovery.noDataBody}
        />
      ) : (
        <section className="mt-4">
          <h2 className="px-1 text-[11px] font-bold uppercase tracking-wide text-muted">
            {t.features.recovery.history}
          </h2>
          <div className="card mt-2 divide-y divide-line">
            {last7.map((entry) => {
              const entryScore = recoveryScore(entry)
              return (
                <div key={entry.id} className="flex items-center justify-between gap-2 p-3">
                  <span className="text-[11px] font-semibold text-muted">
                    {formatShortDate(new Date(`${entry.date}T12:00:00`), locale)}
                  </span>
                  <span className="flex items-center gap-3 text-[11px] font-bold tabular-nums">
                    {entry.sleepHours !== null ? <span>😴 {formatNumber(entry.sleepHours)}</span> : null}
                    {entryScore !== null ? (
                      <span className="text-accent">{entryScore}</span>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </span>
                </div>
              )
            })}
          </div>
        </section>
      )}

      <div className="mt-3 grid grid-cols-3 gap-2">
        {[
          { label: t.features.recovery.sleepAvg, value: avg((entry) => entry.sleepHours) },
          { label: t.features.recovery.sorenessAvg, value: avg((entry) => entry.soreness) },
          { label: t.features.recovery.energyAvg, value: avg((entry) => entry.energy) },
        ].map((item) => (
          <div key={item.label} className="card p-3 text-center">
            <p className="text-base font-extrabold tabular-nums">
              {item.value === null ? '—' : formatNumber(Math.round(item.value * 10) / 10)}
            </p>
            <p className="mt-0.5 text-[9px] font-semibold leading-tight text-muted">{item.label}</p>
          </div>
        ))}
      </div>

      {toast ? <Toast message={toast} onDone={() => setToast(null)} /> : null}
    </div>
  )
}
