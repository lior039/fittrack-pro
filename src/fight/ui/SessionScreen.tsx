import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { createId } from '../../lib/id'
import { ConfirmDialog } from '../../components/ui'
import {
  blockDurationMs,
  checkpoint,
  createRun,
  endEarly,
  extendRest,
  locate,
  pause,
  positionMs,
  resume,
  skip,
  start,
  summarize,
  tick,
  totalMs,
  type RunState,
} from '../engine'
import {
  compileCustom,
  compileDefenseDrill,
  compilePlan,
  compileRecovery,
  cueAllowed,
  type Call,
  type Cue,
  type Timeline,
} from '../timeline'
import { sequenceLabel, sequenceSpoken } from '../drills'
import { validateSequence, type FightProfile } from '../safety'
import {
  beginRun,
  buildRecord,
  clearActiveRun,
  loadActiveRun,
  saveActiveRun,
  saveReadiness,
  saveSession,
  type FightSessionRecord,
  type SelfAnswer,
} from '../store'
import {
  acquireWakeLock,
  bell,
  cancelSpeech,
  detectHebrewVoice,
  releaseWakeLock,
  speak,
  unlockAudio,
  vibrate,
  type VoiceStatus,
} from '../audio'
import { BigButton, Card, Chip, Iso, fmtClock, go, useFightProfile } from './shared'

const iso = () => new Date().toISOString()
const RATE: Record<FightProfile['tempo'], number> = { slow: 0.9, normal: 1, fast: 1.1 }
const STALE_MS = 1500

/** Builds the requested timeline. URL input is untrusted: custom sequences are re-validated here. */
function timelineFromUrl(profile: FightProfile): Timeline | null {
  const q = new URLSearchParams(window.location.hash.split('?')[1] ?? '')
  const src = q.get('src') ?? 'plan'
  const day = { noKicks: q.get('nk') === '1', noBag: q.get('nb') === '1' }
  if (src === 'defense') return compileDefenseDrill(profile, day)
  if (src === 'recovery') return compileRecovery(profile)
  if (src === 'custom') {
    const context = q.get('ctx') === 'bag' && profile.hasBag ? 'bag' : 'shadow'
    const rounds = Math.min(6, Math.max(1, Number(q.get('r')) || 3))
    const calls: Call[] = (q.get('c') ?? '')
      .split(';')
      .map((s) => s.split(',').filter(Boolean).slice(0, 8))
      .filter((seq) => validateSequence(seq, profile, { context, day, week: null }).ok)
      .slice(0, 12)
      .map((seq) => ({ seq, label: sequenceLabel(seq), spoken: sequenceSpoken(seq) }))
    if (calls.length === 0) return null
    return compileCustom((q.get('t') ?? 'סבבים אישיים').slice(0, 60), calls, rounds, context, profile)
  }
  const w = Number(q.get('w')) || profile.plan.week
  const s = Number(q.get('s'))
  const m = [15, 20, 30, 45, 60].includes(Number(q.get('m'))) ? (Number(q.get('m')) as FightProfile['minutes']) : profile.minutes
  return compilePlan(w, Number.isFinite(s) ? s : profile.plan.slot, profile, { minutes: m, day })
}

type Phase = 'loading' | 'prep' | 'player' | 'summary' | 'blocked' | 'error'

const isDone = (s: RunState['status']) => s === 'completed' || s === 'ended-early'

export function SessionScreen() {
  const { profile, loaded } = useFightProfile()
  const [phase, setPhase] = useState<Phase>('loading')
  const [, force] = useReducer((x: number) => x + 1, 0)
  const runRef = useRef<RunState | null>(null)
  const lastPosRef = useRef(0)
  const lastIndexRef = useRef(-1)
  const lastSaveRef = useRef(0)
  const lastSetupSecRef = useRef(-1)
  const lastBellRef = useRef(0)
  const finishingRef = useRef(false)
  const [caption, setCaption] = useState<{ text: string; kind: Cue['kind'] } | null>(null)
  const [voice, setVoice] = useState<VoiceStatus>('unknown')
  // Detect early (voices load asynchronously) so a fresh start or a restored run can speak.
  useEffect(() => {
    let alive = true
    void detectHebrewVoice(4000).then((v) => {
      if (alive) setVoice((cur) => (cur === 'unknown' ? (v ? 'available' : 'unavailable') : cur))
    })
    return () => {
      alive = false
    }
  }, [])
  const [hiddenPause, setHiddenPause] = useState(false)
  const [confirm, setConfirm] = useState<'end' | 'safety' | null>(null)
  const [record, setRecord] = useState<FightSessionRecord | null>(null)
  const [safetyStop, setSafetyStop] = useState(false)
  const [wake, setWake] = useState<'granted' | 'unsupported' | 'denied' | null>(null)
  const [countdown, setCountdown] = useState<FightProfile['gloveCountdownSec']>(20)
  const [checks, setChecks] = useState<Record<string, boolean>>({})
  const releaseLockRef = useRef<(() => void) | null>(null)

  /* -------------------------------------------------- load + single-session lock */
  useEffect(() => {
    if (!loaded) return
    setCountdown(profile.gloveCountdownSec)
    let cancelled = false
    const init = async () => {
      const locks = (navigator as Navigator & { locks?: LockManager }).locks
      if (locks) {
        const got = await new Promise<boolean>((resolve) => {
          void locks.request('fight-academy-session', { ifAvailable: true }, (lock) => {
            if (!lock) {
              resolve(false)
              return undefined
            }
            resolve(true)
            return new Promise<void>((release) => {
              releaseLockRef.current = release
            })
          })
        })
        if (!got) {
          if (!cancelled) setPhase('blocked')
          return
        }
      }
      const existing = await loadActiveRun().catch(() => null)
      if (cancelled) return
      if (existing && existing.status !== 'completed' && existing.status !== 'ended-early') {
        runRef.current = existing
        lastPosRef.current = existing.posMs
        setPhase(existing.status === 'ready' ? 'prep' : 'player')
        return
      }
      const timeline = timelineFromUrl(profile)
      if (!timeline) {
        setPhase('error')
        return
      }
      runRef.current = createRun(createId('fs'), timeline)
      setPhase('prep')
    }
    void init().catch(() => !cancelled && setPhase('error'))
    return () => {
      cancelled = true
      releaseLockRef.current?.()
      releaseLockRef.current = null
    }
  }, [loaded, profile])

  const persist = useCallback((run: RunState) => {
    lastSaveRef.current = performance.now()
    void saveActiveRun(checkpoint(run, performance.now(), iso())).catch(() => undefined)
  }, [])

  const commit = useCallback(
    (next: RunState, save: boolean) => {
      runRef.current = next
      if (save) persist(next)
      force()
    },
    [persist],
  )

  const say = useCallback(
    (text: string) => {
      if (!profile.sound.voice || voice !== 'available') return
      const delay = performance.now() - lastBellRef.current < 900 ? 900 : 0
      const go = () => {
        if (runRef.current?.status === 'running' || runRef.current?.status === 'setup')
          void speak(text, { volume: profile.sound.voiceVolume, rate: RATE[profile.tempo] }).then((ok) => {
            if (!ok) setVoice('failed')
          })
      }
      if (delay) window.setTimeout(go, delay)
      else go()
    },
    [profile, voice],
  )

  const ring = useCallback(
    (kind: Parameters<typeof bell>[0]) => {
      if (!profile.sound.bells) return
      lastBellRef.current = performance.now()
      bell(kind, profile.sound.bellVolume)
    },
    [profile],
  )

  /* --------------------------------------------------------------- finish */
  const finish = useCallback(
    async (run: RunState) => {
      if (finishingRef.current) return
      finishingRef.current = true
      cancelSpeech()
      releaseWakeLock()
      try {
        const saved = await saveSession(buildRecord(run, performance.now()))
        await clearActiveRun()
        setRecord(saved)
      } catch {
        // The active run stays stored, so nothing is lost; the summary still shows.
      }
      setPhase('summary')
    },
    [],
  )

  /* ----------------------------------------------------------- main loop */
  useEffect(() => {
    if (phase !== 'player') return
    const id = window.setInterval(() => {
      const run = runRef.current
      if (!run) return
      const now = performance.now()
      const before = run.status
      const next = tick(run, now, iso())
      let save = next.status !== before

      if (next.status === 'setup' && next.setupEndsMono !== null) {
        const left = Math.ceil((next.setupEndsMono - now) / 1000)
        if (left !== lastSetupSecRef.current) {
          lastSetupSecRef.current = left
          if (left === 10 && next.setupKind === 'gloves') say('עוד עשר שניות מתחילים')
          if (left <= 3 && left > 0) ring('tick')
        }
      }

      if (next.status === 'running') {
        const pos = positionMs(next, now)
        const here = locate(next, pos)
        if (here.index !== lastIndexRef.current) {
          const prev = lastIndexRef.current >= 0 ? next.timeline.blocks[lastIndexRef.current] : null
          if (here.block.kind === 'round') ring('round')
          else if (prev?.kind === 'round') ring('rest')
          else ring(lastIndexRef.current === -1 ? 'round' : 'tick')
          vibrate(here.block.kind === 'round' ? [200, 80, 200] : 150)
          lastIndexRef.current = here.index
          save = true
        }
        // Fire cues whose time passed since the last loop; late ones are dropped (no backlog).
        let blockStart = 0
        for (const block of next.timeline.blocks) {
          const dur = blockDurationMs(next, block)
          if (blockStart > pos) break
          if (blockStart + dur >= lastPosRef.current) {
            for (const cue of block.cues) {
              const at = blockStart + cue.atSec * 1000
              if (at > lastPosRef.current && at <= pos && pos - at <= STALE_MS) {
                if (!cueAllowed(cue, block, profile, next.timeline.day)) continue
                setCaption({ text: cue.text, kind: cue.kind })
                if (cue.kind === 'time') ring('warn')
                say(cue.spoken)
              }
            }
          }
          blockStart += dur
        }
        lastPosRef.current = pos
        if (now - lastSaveRef.current > 10_000) save = true
      }

      if (isDone(next.status) && !isDone(before)) {
        ring('finish')
        say(next.status === 'completed' ? 'סיימנו. כל הכבוד על העבודה.' : 'האימון נשמר.')
        runRef.current = next
        void finish(next)
        return
      }
      if (next !== run || save) commit(next, save)
      else force()
    }, 200)
    return () => window.clearInterval(id)
  }, [phase, commit, finish, profile, ring, say])

  /* -------------------------------------------- visibility, unload, wake lock */
  useEffect(() => {
    if (phase !== 'player') return
    const onVisibility = () => {
      const run = runRef.current
      if (!run) return
      if (document.visibilityState === 'hidden') {
        if (run.status === 'running' || run.status === 'setup') {
          cancelSpeech()
          commit(pause(run, performance.now()), true)
          setHiddenPause(true)
        }
        releaseWakeLock()
      }
    }
    const onHide = () => {
      const run = runRef.current
      if (run) void saveActiveRun(checkpoint(run, performance.now(), iso()))
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', onHide)
    }
  }, [phase, commit])

  useEffect(
    () => () => {
      cancelSpeech()
      releaseWakeLock()
    },
    [],
  )

  /* ----------------------------------------------------------- actions */
  const soundTest = async () => {
    await unlockAudio()
    bell('round', profile.sound.bellVolume)
    setVoice('checking')
    const v = await detectHebrewVoice()
    if (!v) {
      setVoice('unavailable')
      return
    }
    const ok = await speak('בדיקת שמע. עוד עשר שניות מתחילים.', { volume: profile.sound.voiceVolume, rate: RATE[profile.tempo] })
    setVoice(ok ? 'available' : 'failed')
  }

  const begin = async () => {
    const run = runRef.current
    if (!run) return
    await unlockAudio()
    if (voice === 'unknown') {
      const v = await detectHebrewVoice(2500)
      setVoice(v ? 'available' : 'unavailable')
    }
    const stored = await beginRun(run.id, run.timeline)
    const started = start(stored, performance.now(), countdown, iso())
    lastIndexRef.current = -1
    lastPosRef.current = -1
    setWake(await acquireWakeLock())
    commit(started, true)
    setPhase('player')
  }

  const togglePause = async () => {
    const run = runRef.current
    if (!run) return
    const now = performance.now()
    if (run.status === 'running' || run.status === 'setup') {
      cancelSpeech()
      commit(pause(run, now), true)
    } else if (run.status === 'paused' || run.status === 'interrupted') {
      await unlockAudio()
      setHiddenPause(false)
      setWake(await acquireWakeLock())
      lastIndexRef.current = locate(run, run.posMs).index
      commit(resume(run, now, 3), true)
    } else if (run.status === 'ready') {
      await begin()
    }
  }

  const doSkip = () => {
    const run = runRef.current
    if (!run) return
    cancelSpeech()
    const next = skip(run, performance.now())
    lastPosRef.current = positionMs(next, performance.now())
    commit(next, true)
    if (isDone(next.status)) void finish(next)
  }

  const doEnd = (safety: boolean) => {
    const run = runRef.current
    setConfirm(null)
    if (!run) return
    const ended = endEarly(run, performance.now(), iso())
    runRef.current = ended
    if (safety) {
      setSafetyStop(true)
      void saveReadiness({ requireCheck: true, answer: 'pain', date: iso().slice(0, 10) })
    }
    void finish(ended)
  }

  /* --------------------------------------------------------------- views */
  if (phase === 'loading') return <p className="p-6 text-muted">טוען…</p>
  if (phase === 'blocked')
    return (
      <div className="mx-auto max-w-md p-6">
        <Card>
          <p className="text-lg font-extrabold">אימון כבר פתוח בלשונית או בחלון אחר</p>
          <p className="mt-2 text-sm text-muted">כדי למנוע אימון כפול, אפשר להמשיך רק במקום אחד. סגור את הלשונית השנייה ונסה שוב.</p>
          <div className="mt-4">
            <BigButton variant="ghost" onClick={() => go('')}>
              חזרה
            </BigButton>
          </div>
        </Card>
      </div>
    )
  if (phase === 'error' || !runRef.current)
    return (
      <div className="mx-auto max-w-md p-6">
        <Card>
          <p className="text-lg font-extrabold">לא ניתן לבנות את האימון</p>
          <p className="mt-2 text-sm text-muted">ייתכן שכל הקריאות נחסמו לפי הפרופיל, או שהקישור לא תקין.</p>
          <div className="mt-4">
            <BigButton variant="ghost" onClick={() => go('')}>
              חזרה
            </BigButton>
          </div>
        </Card>
      </div>
    )

  const run = runRef.current
  if (phase === 'summary') return <Summary run={run} record={record} safetyStop={safetyStop} />
  if (phase === 'prep')
    return (
      <Prep
        run={run}
        voice={voice}
        countdown={countdown}
        setCountdown={setCountdown}
        checks={checks}
        setChecks={setChecks}
        onSoundTest={() => void soundTest()}
        onStart={() => void begin()}
        voiceWanted={profile.sound.voice}
      />
    )

  /* --------------------------------------------------------------- player */
  const now = performance.now()
  const pos = positionMs(run, now)
  const here = locate(run, pos)
  const rounds = run.timeline.blocks.filter((b) => b.kind === 'round').length
  const setupLeft = run.status === 'setup' && run.setupEndsMono !== null ? Math.max(0, (run.setupEndsMono - now) / 1000) : null
  const paused = run.status === 'paused' || run.status === 'interrupted'
  const nextBlock = run.timeline.blocks[here.index + 1]
  const phaseColor =
    here.block.kind === 'round' ? 'bg-accent text-accent-ink' : here.block.kind === 'rest' ? 'bg-[var(--fa-gold)] text-black' : 'bg-elevated text-ink'

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pb-safe pt-4">
      <div className="flex items-center justify-between gap-2">
        <span className={`rounded-full px-3 py-1.5 text-sm font-extrabold ${phaseColor}`}>
          {setupLeft !== null ? (run.setupKind === 'gloves' ? 'הכנה: כפפות' : 'ממשיכים') : here.block.title}
        </span>
        {here.block.roundNumber ? (
          <span className="text-sm font-bold text-muted">
            סיבוב <Iso>{here.block.roundNumber}</Iso> מתוך <Iso>{rounds}</Iso>
          </span>
        ) : null}
      </div>

      <div className="mt-4 text-center" aria-live="polite">
        <p className="font-extrabold tabular-nums leading-none" style={{ fontSize: 'clamp(72px, 26vw, 120px)' }}>
          <Iso>{fmtClock(setupLeft ?? here.remainingMs / 1000)}</Iso>
        </p>
        <p className="mt-2 text-sm text-muted">
          {paused ? (run.status === 'interrupted' ? 'הופסק — ממתין להמשך' : 'מושהה') : setupLeft !== null ? 'מתחילים בקרוב' : 'נותר בשלב'}
        </p>
      </div>

      <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-line" aria-hidden="true">
        <div className="h-full rounded-full bg-[var(--fa-gold)]" style={{ width: `${(pos / totalMs(run)) * 100}%` }} />
      </div>
      <p className="mt-1 text-center text-xs text-muted">
        <Iso>{fmtClock(pos / 1000)}</Iso> / <Iso>{fmtClock(totalMs(run) / 1000)}</Iso>
      </p>

      <div
        className={`mt-4 min-h-28 rounded-3xl border p-4 text-center ${caption?.kind === 'call' ? 'border-accent/60' : 'border-line'}`}
        role="status"
        aria-live="assertive"
      >
        <p className="font-extrabold leading-snug" style={{ fontSize: 'clamp(22px, 7vw, 32px)' }}>
          {caption?.text ?? here.block.guidance}
        </p>
        {(voice === 'unavailable' || voice === 'failed') && profile.sound.voice ? (
          <p className="mt-2 text-xs text-muted">אין קול עברי זמין במכשיר — מוצגות כתוביות ופעמונים.</p>
        ) : null}
      </div>

      {hiddenPause ? (
        <p className="mt-3 rounded-2xl bg-accent-soft p-3 text-sm">
          האימון הושהה כשהמסך הוסתר. מיקום: {here.block.title}, נותרו <Iso>{fmtClock(here.remainingMs / 1000)}</Iso>.
        </p>
      ) : null}
      {wake === 'denied' || wake === 'unsupported' ? (
        <p className="mt-2 text-xs text-muted">המסך עלול לכבות: הגדר נעילה אוטומטית ל"לעולם לא" בזמן האימון.</p>
      ) : null}

      <p className="mt-3 text-sm text-muted">
        {nextBlock ? (
          <>
            הבא: {nextBlock.title} · <Iso>{fmtClock(nextBlock.durationSec)}</Iso>
          </>
        ) : (
          'השלב האחרון'
        )}
      </p>

      <div className="mt-auto space-y-2 pb-4 pt-4">
        <BigButton onClick={() => void togglePause()} label={paused ? 'המשך' : 'השהה'}>
          <span className="text-xl">{paused ? 'המשך (ספירה של 3)' : run.status === 'setup' ? 'עצור ספירה' : 'השהה'}</span>
        </BigButton>
        <div className="grid grid-cols-3 gap-2">
          <BigButton variant="ghost" onClick={doSkip} disabled={run.status === 'setup'}>
            דלג
          </BigButton>
          <BigButton variant="ghost" onClick={() => caption && say(caption.text)} disabled={!caption}>
            חזור על ההוראה
          </BigButton>
          <BigButton
            variant="ghost"
            onClick={() => commit(extendRest(run, performance.now(), 30), true)}
            disabled={here.block.kind !== 'rest'}
          >
            מנוחה +30
          </BigButton>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <BigButton variant="ghost" onClick={() => setConfirm('end')}>
            סיום מוקדם
          </BigButton>
          <BigButton variant="danger" onClick={() => setConfirm('safety')}>
            כאב / סחרחורת
          </BigButton>
        </div>
      </div>

      <ConfirmDialog
        open={confirm !== null}
        title={confirm === 'safety' ? 'עצירה בטיחותית' : 'לסיים את האימון?'}
        body={
          confirm === 'safety'
            ? 'עוצרים עכשיו. העבודה שעשית נשמרת. לא ממשיכים בגרסה קלה כל עוד יש תסמינים — אימון הבא יתחיל רק אחרי בדיקת מוכנות מחודשת. אם התסמינים נמשכים, פנה לגורם רפואי.'
            : 'הזמן שתרגלת בפועל יישמר. אפשר גם לחזור לאימון.'
        }
        confirmLabel={confirm === 'safety' ? 'עצירה' : 'סיום ושמירה'}
        danger
        onConfirm={() => doEnd(confirm === 'safety')}
        onCancel={() => setConfirm(null)}
      />
    </div>
  )
}

/* ------------------------------------------------------------------ prep */

const SAFETY_ITEMS = [
  { key: 'bag', label: 'השק תלוי יציב ויש מרחב תנועה פנוי סביבו', bagOnly: true },
  { key: 'floor', label: 'רצפה יציבה ולא חלקה, בלי חפצים מסביב', bagOnly: false },
  { key: 'gloves', label: 'עטיפות וכפפות על הידיים לכל מגע בשק', bagOnly: true },
  { key: 'phone', label: 'הטלפון מחוץ לאזור המכות ולתנועת השק', bagOnly: false },
  { key: 'feel', label: 'אין כאב, סחרחורת או קוצר נשימה חריג', bagOnly: false },
]

function Prep({
  run,
  voice,
  countdown,
  setCountdown,
  checks,
  setChecks,
  onSoundTest,
  onStart,
  voiceWanted,
}: {
  run: RunState
  voice: VoiceStatus
  countdown: FightProfile['gloveCountdownSec']
  setCountdown: (v: FightProfile['gloveCountdownSec']) => void
  checks: Record<string, boolean>
  setChecks: (v: Record<string, boolean>) => void
  onSoundTest: () => void
  onStart: () => void
  voiceWanted: boolean
}) {
  const hasBag = run.timeline.blocks.some((b) => b.context === 'bag')
  const items = SAFETY_ITEMS.filter((i) => hasBag || !i.bagOnly)
  const ready = items.every((i) => checks[i.key])
  const voiceText: Record<VoiceStatus, string> = {
    unknown: 'עוד לא נבדק',
    checking: 'בודק…',
    available: 'קול עברי זמין ופועל',
    unavailable: 'אין קול עברי במכשיר — יוצגו כתוביות ופעמונים',
    failed: 'הקול לא הופעל — יוצגו כתוביות ופעמונים',
  }
  return (
    <div className="mx-auto w-full max-w-md space-y-3 px-4 pb-8 pt-5">
      <button type="button" onClick={() => go('')} className="fa-tap text-sm font-bold text-muted">
        <span aria-hidden="true" className="rtl:rotate-180 inline-block">←</span> חזרה
      </button>
      <h1 className="text-2xl font-extrabold leading-tight">{run.timeline.title}</h1>
      <p className="text-[15px] leading-relaxed">{run.timeline.objective}</p>
      <Card>
        <p className="text-sm font-bold text-muted">
          סה״כ <Iso>{fmtClock(run.timeline.totalSec)}</Iso> · {run.timeline.equipment} · {run.timeline.effort}
        </p>
        <ol className="mt-2 space-y-1 text-sm">
          {run.timeline.blocks.map((b) => (
            <li key={b.id} className="flex justify-between gap-2">
              <span>{b.title}</span>
              <span className="tabular-nums text-muted">
                <Iso>{fmtClock(b.durationSec)}</Iso>
              </span>
            </li>
          ))}
        </ol>
        {run.timeline.notes.includes('no-bag') ? <p className="mt-2 text-sm text-muted">סבבי השק עברו לצל באותו משך.</p> : null}
      </Card>

      <Card>
        <p className="text-base font-extrabold">לפני הסיבוב הראשון</p>
        {items.map((item) => (
          <label key={item.key} className="flex min-h-12 items-center gap-3 text-[15px]">
            <input
              type="checkbox"
              className="size-6 accent-[var(--app-accent)]"
              checked={!!checks[item.key]}
              onChange={(e) => setChecks({ ...checks, [item.key]: e.target.checked })}
            />
            <span>{item.label}</span>
          </label>
        ))}
        <p className="mt-1 text-sm text-muted">מתחממים בהדרגה ומתאמנים במאמץ מבוקר. עוצרים בכל כאב.</p>
      </Card>

      <Card>
        <p className="text-base font-extrabold">בדיקת שמע</p>
        <p className="mt-1 text-sm text-muted">
          {voiceWanted ? `קול: ${voiceText[voice]}` : 'בחרת פעמונים וכתוביות בלבד.'} אם לא שמעת פעמון, בדוק שהמתג השקט כבוי והעוצמה
          למעלה.
        </p>
        <div className="mt-3">
          <BigButton variant="soft" onClick={onSoundTest}>
            השמע פעמון וקול לדוגמה
          </BigButton>
        </div>
      </Card>

      <Card>
        <p className="text-base font-extrabold">זמן ללבוש כפפות</p>
        <p className="mt-1 text-sm text-muted">לא נכלל בזמן האימון.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {([0, 10, 20, 30] as const).map((s) => (
            <Chip key={s} active={countdown === s} onClick={() => setCountdown(s)}>
              {s === 0 ? 'בלי' : `${s} שנ׳`}
            </Chip>
          ))}
        </div>
      </Card>

      <div className="sticky bottom-3">
        <BigButton onClick={onStart} disabled={!ready}>
          <span className="text-xl">התחל אימון</span>
        </BigButton>
        {!ready ? <p className="mt-1 text-center text-sm text-muted">סמן את כל בדיקות הבטיחות כדי להתחיל.</p> : null}
      </div>
    </div>
  )
}

/* --------------------------------------------------------------- summary */

function Summary({ run, record, safetyStop }: { run: RunState; record: FightSessionRecord | null; safetyStop: boolean }) {
  const summary = summarize(run, performance.now())
  const [effort, setEffort] = useState<number | null>(record?.effort ?? null)
  const [answer, setAnswer] = useState<SelfAnswer | null>(null)
  const [notes, setNotes] = useState('')
  const [saved, setSaved] = useState(false)
  const save = async () => {
    if (!record) return
    await saveSession({
      ...record,
      effort,
      selfChecks: answer ? [{ question: run.timeline.selfCheck, answer }] : [],
      notes,
    })
    setSaved(true)
  }
  return (
    <div className="mx-auto w-full max-w-md space-y-3 px-4 pb-8 pt-6">
      <h1 className="text-2xl font-extrabold">{run.status === 'completed' ? 'האימון הושלם' : 'האימון נשמר'}</h1>
      {safetyStop ? (
        <Card className="border-danger/50">
          <p className="font-bold text-danger">עצרת בגלל תסמינים</p>
          <p className="mt-1 text-sm leading-relaxed">
            נח עכשיו. לפני אימון נוסף תתבקש לבדיקת מוכנות מחודשת. אם התסמינים נמשכים או חוזרים, פנה לגורם רפואי.
          </p>
        </Card>
      ) : null}
      <Card>
        <dl className="grid grid-cols-2 gap-3">
          <SumStat label="זמן תרגול בפועל" value={fmtClock(summary.practicedSec)} />
          <SumStat label="מתוכנן" value={fmtClock(summary.plannedSec)} />
          <SumStat label="סיבובים שהושלמו" value={`${summary.roundsCompleted} / ${summary.roundsPlanned}`} />
          <SumStat label="מנוחה" value={fmtClock(summary.restSec)} />
        </dl>
        {summary.blocks.some((b) => b.skipped) ? (
          <p className="mt-2 text-sm text-muted">דילגת על: {summary.blocks.filter((b) => b.skipped).map((b) => b.title).join(', ')}</p>
        ) : null}
        <p className="mt-2 text-sm text-muted">{record ? 'נשמר אוטומטית בהיסטוריה.' : 'השמירה נכשלה — האימון עדיין שמור כפעיל ולא אבד.'}</p>
      </Card>

      {record ? (
        <Card>
          <p className="text-base font-extrabold">משוב (אופציונלי)</p>
          <p className="mt-2 text-sm font-bold">{run.timeline.selfCheck}</p>
          <div className="mt-2 flex gap-2">
            {(
              [
                ['yes', 'כן'],
                ['partly', 'חלקית'],
                ['no', 'לא'],
              ] as const
            ).map(([value, label]) => (
              <Chip key={value} active={answer === value} onClick={() => setAnswer(value)}>
                {label}
              </Chip>
            ))}
          </div>
          <p className="mt-3 text-sm font-bold">כמה מאמץ זה הרגיש? (1–10)</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={effort === n}
                onClick={() => setEffort(n)}
                className={`size-12 rounded-full border text-sm font-bold ${effort === n ? 'border-accent bg-accent text-accent-ink' : 'border-line'}`}
              >
                {n}
              </button>
            ))}
          </div>
          <label className="mt-3 block text-sm font-bold" htmlFor="fa-notes">
            הערה
          </label>
          <textarea
            id="fa-notes"
            value={notes}
            maxLength={500}
            onChange={(e) => setNotes(e.target.value)}
            className="mt-1 w-full rounded-2xl border border-line bg-surface p-3 text-[15px]"
            rows={3}
          />
          <div className="mt-3">
            <BigButton onClick={() => void save()} disabled={saved}>
              {saved ? 'המשוב נשמר' : 'שמירת משוב'}
            </BigButton>
          </div>
        </Card>
      ) : null}
      <BigButton variant="ghost" onClick={() => go('')}>
        חזרה לאקדמיה
      </BigButton>
    </div>
  )
}

function SumStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-xl font-extrabold tabular-nums">
        <Iso>{value}</Iso>
      </dd>
    </div>
  )
}
