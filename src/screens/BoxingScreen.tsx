import { useEffect, useMemo, useRef, useState } from 'react'
import { useI18n } from '../i18n/I18nProvider'
import { useSettings } from '../state/SettingsProvider'
import { goBack } from '../navigation'
import { Button, EmptyState, NumberField, ScreenHeader, Toast } from '../components/ui'
import { PauseIcon, PlayIcon, RefreshIcon, TimerIcon } from '../components/icons'
import {
  BOXING_PRESETS,
  activeElapsedMs,
  intervalSnapshot,
  normalizeIntervalConfig,
  playBell,
  vibrate,
  type IntervalConfig,
} from '../lib/timer'
import { BOXING_DRILLS, FOCUS_LABELS } from '../data/boxing'
import { createId } from '../lib/id'
import { todayKey, formatClock } from '../lib/format'
import { putRecord } from '../db'
import { useAsyncData } from '../hooks/useAsyncData'
import { readAll } from '../db'
import type { BoxingSessionRecord } from '../db/types'

const PRESET_LABELS: Record<string, keyof ReturnType<typeof useI18n>['t']['boxing']> = {
  classic12: 'presetClassic',
  heavybag8: 'presetHeavyBag',
  shadow6: 'presetShadow',
  conditioning20: 'presetConditioning',
  hiit10: 'presetHiit',
}

export function BoxingScreen() {
  const { t, language, formatNumber } = useI18n()
  const { settings } = useSettings()
  const [config, setConfig] = useState<IntervalConfig>(BOXING_PRESETS[0]!.config)
  const [preset, setPreset] = useState('classic12')
  const [startedAtMs, setStartedAtMs] = useState<number | null>(null)
  const [pausedAtMs, setPausedAtMs] = useState<number | null>(null)
  const [pausedTotalMs, setPausedTotalMs] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const [toast, setToast] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const lastKey = useRef<string | null>(null)

  const { data: history, reload } = useAsyncData<BoxingSessionRecord[]>(
    () => readAll<BoxingSessionRecord>('boxingSessions'),
    [],
  )

  const running = startedAtMs !== null
  const paused = pausedAtMs !== null

  useEffect(() => {
    if (!running || paused) return
    const timer = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(timer)
  }, [running, paused])

  const elapsedMs =
    startedAtMs === null ? 0 : activeElapsedMs(startedAtMs, now, pausedAtMs, pausedTotalMs)
  const snapshot = useMemo(() => intervalSnapshot(config, elapsedMs), [config, elapsedMs])
  const totalSec = config.prepSec + config.rounds * config.roundSec + (config.rounds - 1) * config.restSec

  // Cue once per phase change. Snapshot is timestamp-based, so a throttled tab
  // can skip a phase but the cue never repeats.
  useEffect(() => {
    if (!running) return
    const key = `${snapshot.phase}-${snapshot.round}`
    if (lastKey.current === key) return
    lastKey.current = key
    if (snapshot.phase === 'done') {
      if (settings.rest.sound) playBell('finish')
      if (settings.rest.vibration) vibrate([200, 100, 200])
      return
    }
    if (settings.rest.sound) playBell(snapshot.phase === 'rest' ? 'rest' : 'round')
    if (settings.rest.vibration) vibrate(70)
  }, [snapshot.phase, snapshot.round, running, settings.rest.sound, settings.rest.vibration])

  const begin = () => {
    lastKey.current = null
    setStartedAtMs(Date.now())
    setPausedAtMs(null)
    setPausedTotalMs(0)
    setNow(Date.now())
    setSaved(false)
    if (settings.rest.sound) playBell('round')
  }

  const reset = () => {
    setStartedAtMs(null)
    setPausedAtMs(null)
    setPausedTotalMs(0)
    lastKey.current = null
  }

  const togglePause = () => {
    if (paused) {
      setPausedTotalMs((total) => total + (Date.now() - (pausedAtMs ?? Date.now())))
      setPausedAtMs(null)
      setNow(Date.now())
      return
    }
    setPausedAtMs(Date.now())
  }

  const saveSession = async () => {
    const record: BoxingSessionRecord = {
      id: createId('boxing'),
      date: todayKey(),
      rounds: config.rounds,
      roundSec: config.roundSec,
      restSec: config.restSec,
      completedRounds: snapshot.completedRounds,
      totalSec: Math.round(elapsedMs / 1000),
      preset,
      notes: '',
    }
    await putRecord('boxingSessions', record)
    setSaved(true)
    reload()
    setToast(t.boxing.sessionSaved)
  }

  const phaseLabel =
    snapshot.phase === 'prep'
      ? t.boxing.getReady
      : snapshot.phase === 'rest'
        ? t.boxing.restPhase
        : snapshot.phase === 'done'
          ? t.boxing.finished
          : t.boxing.round

  return (
    <div className="mx-auto w-full max-w-md px-5 pb-6">
      <ScreenHeader title={t.boxing.title} subtitle={t.boxing.subtitle} back={() => goBack('workouts')} />

      <section className="card relative mt-4 overflow-hidden p-5 text-center">
        <div
          className={`pointer-events-none absolute inset-0 ${
            snapshot.phase === 'rest' ? 'bg-blue-500/5' : snapshot.phase === 'round' ? 'bg-accent-soft' : ''
          }`}
        />
        <div className="relative">
          <p className="text-[11px] font-bold uppercase tracking-wide text-muted">
            {phaseLabel}
            {snapshot.phase === 'round' || snapshot.phase === 'rest'
              ? ` ${formatNumber(Math.min(snapshot.round, config.rounds))} / ${formatNumber(config.rounds)}`
              : ''}
          </p>
          <p
            className={`mt-2 text-[56px] font-extrabold leading-none tabular-nums ${
              snapshot.isWarning ? 'text-danger' : 'text-ink'
            }`}
          >
            {formatClock(snapshot.remainingSec)}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-muted">
            {formatClock(snapshot.totalRemainingSec)} {t.common.total}
          </p>

          <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-line">
            <div
              className="h-full rounded-full bg-accent transition-[width] duration-200"
              style={{
                width: `${
                  snapshot.phaseDurationSec > 0
                    ? ((snapshot.phaseDurationSec - snapshot.remainingSec) / snapshot.phaseDurationSec) * 100
                    : 0
                }%`,
              }}
            />
          </div>

          <div className="mt-5 flex justify-center gap-2">
            {!running ? (
              <Button onClick={begin}>
                <PlayIcon className="size-4" />
                {t.boxing.start}
              </Button>
            ) : (
              <>
                <Button onClick={togglePause} variant="ghost">
                  {paused ? <PlayIcon className="size-4" /> : <PauseIcon className="size-4" />}
                  {paused ? t.boxing.resume : t.boxing.pause}
                </Button>
                <Button variant="ghost" onClick={reset}>
                  <RefreshIcon className="size-4" />
                  {t.boxing.reset}
                </Button>
                {snapshot.phase === 'done' && !saved ? (
                  <Button onClick={() => void saveSession()}>{t.boxing.saveSession}</Button>
                ) : null}
              </>
            )}
          </div>
          <p className="mt-3 text-[10px] leading-relaxed text-muted">{t.boxing.bagHint}</p>
        </div>
      </section>

      <h2 className="mt-5 px-1 text-[11px] font-bold uppercase tracking-wide text-muted">
        {t.boxing.presets}
      </h2>
      <div className="-mx-5 mt-2 overflow-x-auto px-5 no-scrollbar">
        <div className="flex gap-2">
          {BOXING_PRESETS.map((entry) => {
            const active = entry.preset === preset
            const labelKey = PRESET_LABELS[entry.preset]
            return (
              <button
                key={entry.preset}
                type="button"
                onClick={() => {
                  setPreset(entry.preset)
                  setConfig(normalizeIntervalConfig(entry.config))
                  reset()
                }}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-bold ${
                  active ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface text-muted'
                }`}
              >
                {labelKey ? t.boxing[labelKey] : entry.preset}
              </button>
            )
          })}
        </div>
      </div>

      <section className="card mt-3 p-4">
        <h2 className="text-sm font-bold">{t.boxing.settings}</h2>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <NumberField
            label={t.boxing.rounds}
            value={config.rounds}
            min={1}
            max={60}
            onChange={(value) =>
              setConfig((current) => normalizeIntervalConfig({ ...current, rounds: value ?? 1 }))
            }
          />
          <NumberField
            label={`${t.boxing.roundLength} (${t.common.sec})`}
            value={config.roundSec}
            min={5}
            max={3600}
            step={15}
            onChange={(value) =>
              setConfig((current) => normalizeIntervalConfig({ ...current, roundSec: value ?? 180 }))
            }
          />
          <NumberField
            label={`${t.boxing.restLength} (${t.common.sec})`}
            value={config.restSec}
            min={0}
            max={1800}
            step={15}
            onChange={(value) =>
              setConfig((current) => normalizeIntervalConfig({ ...current, restSec: value ?? 60 }))
            }
          />
          <NumberField
            label={`${t.boxing.prep} (${t.common.sec})`}
            value={config.prepSec}
            min={0}
            max={120}
            step={5}
            onChange={(value) =>
              setConfig((current) => normalizeIntervalConfig({ ...current, prepSec: value ?? 10 }))
            }
          />
        </div>
        <p className="mt-2 text-[10px] text-muted">
          {t.common.total}: {formatClock(totalSec)}
        </p>
      </section>

      <h2 className="mt-5 px-1 text-[11px] font-bold uppercase tracking-wide text-muted">
        {t.boxing.drills}
      </h2>
      <div className="mt-2 space-y-2">
        {BOXING_DRILLS.map((drill) => (
          <div key={drill.id} className="card p-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold">{language === 'he' ? drill.name : drill.nameEn}</p>
              <span className="chip">{FOCUS_LABELS[drill.focus][language]}</span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              {language === 'he' ? drill.description : drill.descriptionEn}
            </p>
          </div>
        ))}
      </div>

      <h2 className="mt-5 px-1 text-[11px] font-bold uppercase tracking-wide text-muted">
        {t.boxing.history}
      </h2>
      {history.length === 0 ? (
        <EmptyState icon={<TimerIcon className="size-5" />} title={t.boxing.noHistory} body={t.boxing.noHistoryBody} />
      ) : (
        <div className="mt-2 space-y-1.5">
          {[...history]
            .sort((a, b) => b.date.localeCompare(a.date))
            .slice(0, 10)
            .map((session) => (
              <div key={session.id} className="card flex items-center justify-between p-3">
                <span className="text-[11px] font-bold">{session.date}</span>
                <span className="text-[11px] font-semibold text-muted tabular-nums">
                  {formatNumber(session.completedRounds)}/{formatNumber(session.rounds)} · {formatClock(session.totalSec)}
                </span>
              </div>
            ))}
        </div>
      )}

      {toast ? <Toast message={toast} onDone={() => setToast(null)} /> : null}
    </div>
  )
}
