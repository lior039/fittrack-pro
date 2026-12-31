import { useEffect, useState } from 'react'
import { listWorkouts } from '../../db/workouts'
import { listActivity } from '../../db/body'
import { recoveryForDate } from '../../db/recovery'
import { addDays, toDayKey } from '../../lib/format'
import { WEEKS, getSessionSpec, nextPosition } from '../curriculum'
import { getTechnique } from '../catalog'
import { recommend, type Readiness, type Recommendation } from '../recommend'
import { compilePlan } from '../timeline'
import { listSessions, loadActiveRun, loadReadiness, saveReadiness, type ReadinessRecord } from '../store'
import type { RunState } from '../engine'
import { BigButton, Card, Chip, Iso, SOLO_NOTE, fmtMinutes, go, useFightProfile } from './shared'

const READINESS: { value: Exclude<Readiness, null>; label: string }[] = [
  { value: 'good', label: 'מרגיש טוב' },
  { value: 'tired', label: 'עייף' },
  { value: 'sore', label: 'כאבי שרירים' },
  { value: 'pain', label: 'כאב / סחרחורת' },
]

export function sessionHref(params: Record<string, string | number | boolean>): string {
  const q = Object.entries(params)
    .map(([k, v]) => `${k}=${encodeURIComponent(String(typeof v === 'boolean' ? (v ? 1 : 0) : v))}`)
    .join('&')
  return `session?${q}`
}

export function TodayScreen() {
  const { profile, loaded } = useFightProfile()
  const [rec, setRec] = useState<Recommendation | null>(null)
  const [active, setActive] = useState<RunState | null>(null)
  const [readiness, setReadiness] = useState<Readiness>(null)
  const [readyRecord, setReadyRecord] = useState<ReadinessRecord | null>(null)
  const [lessTime, setLessTime] = useState(false)
  const [noBag, setNoBag] = useState(false)
  const [noKicks, setNoKicks] = useState(false)
  const [loadError, setLoadError] = useState(false)

  useEffect(() => {
    if (!loaded) return
    let cancelled = false
    const today = toDayKey(new Date())
    const yesterday = toDayKey(addDays(new Date(), -1))
    Promise.all([
      listWorkouts().catch(() => []),
      listActivity().catch(() => []),
      recoveryForDate(today).catch(() => null),
      listSessions().catch(() => []),
      loadActiveRun().catch(() => null),
      loadReadiness().catch(() => null),
    ])
      .then(([workouts, activities, recovery, sessions, run, ready]) => {
        if (cancelled) return
        const todaysAnswer = ready && ready.date === today && !ready.requireCheck ? ready.answer : null
        setReadyRecord(ready)
        setReadiness((current) => current ?? todaysAnswer)
        setActive(run && run.status !== 'completed' && run.status !== 'ended-early' ? run : null)
        setRec(
          recommend({
            profile,
            today,
            yesterday,
            workouts,
            activities,
            recovery,
            fightSessions: sessions,
            readiness: readiness ?? todaysAnswer,
          }),
        )
      })
      .catch(() => setLoadError(true))
    return () => {
      cancelled = true
    }
  }, [loaded, profile, readiness])

  const answerReadiness = async (value: Exclude<Readiness, null>) => {
    setReadiness(value)
    setReadyRecord(
      await saveReadiness({ answer: value, date: toDayKey(new Date()), requireCheck: value === 'pain' }),
    )
  }

  if (!loaded || !rec) return <p className="p-4 text-sm text-muted">{loadError ? 'הטעינה נכשלה.' : 'טוען…'}</p>

  const blockedBySafety = readyRecord?.requireCheck === true && readiness !== 'good' && readiness !== 'tired'
  const spec = rec.spec ?? getSessionSpec(1, 0)
  const minutes = lessTime ? 15 : rec.minutes
  const kicksOff = noKicks || rec.noKicks
  const timeline = spec
    ? compilePlan(spec.week, spec.slot, profile, { minutes, day: { noKicks: kicksOff, noBag } })
    : null
  const next = spec ? getSessionSpec(nextPosition(spec.week, spec.slot).week, nextPosition(spec.week, spec.slot).slot) : null
  const week = WEEKS[(spec?.week ?? 1) - 1]

  return (
    <div className="space-y-3">
      {!profile.setupDone ? (
        <Card className="border-accent/40">
          <p className="text-base font-extrabold">כמה שאלות קצרות לפני שמתחילים</p>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            עמידה, מקום, מגבלות ומשך אימון. אפשר לדלג ולהתחיל עם ברירות מחדל זהירות.
          </p>
          <div className="mt-3">
            <BigButton variant="soft" onClick={() => go('setup')}>
              הגדרת פרופיל
            </BigButton>
          </div>
        </Card>
      ) : null}

      {active ? (
        <Card className="border-accent/50">
          <p className="text-sm font-bold text-accent">יש אימון שלא הסתיים</p>
          <p className="mt-1 text-base font-extrabold">{active.timeline.title}</p>
          <p className="mt-1 text-sm text-muted">האימון הושהה בנקודה האחרונה שנשמרה. זמן שעבר בחוץ לא נספר.</p>
          <div className="mt-3">
            <BigButton onClick={() => go('session')}>חזרה לאימון</BigButton>
          </div>
        </Card>
      ) : null}

      <Card>
        <p className="text-sm font-bold text-muted">איך אתה מרגיש היום? (אופציונלי)</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {READINESS.map((r) => (
            <Chip key={r.value} active={readiness === r.value} onClick={() => void answerReadiness(r.value)}>
              {r.label}
            </Chip>
          ))}
        </div>
        {readyRecord?.requireCheck && readiness !== 'good' && readiness !== 'tired' ? (
          <p className="mt-2 text-sm leading-relaxed text-danger">
            באימון הקודם נעצרת בגלל תסמינים. לפני אימון חדש צריך בדיקת מוכנות מחודשת: בחר איך אתה מרגיש עכשיו.
          </p>
        ) : null}
      </Card>

      {rec.mode === 'stop' ? (
        <Card className="border-danger/50">
          <p className="text-lg font-extrabold text-danger">היום לא מתאמנים</p>
          <p className="mt-2 text-sm leading-relaxed">{rec.reason}</p>
          <p className="mt-2 text-sm text-muted">אין כאן אבחון רפואי. אפשר לבחור שוב כשמרגישים טוב.</p>
        </Card>
      ) : (
        <Card className="relative overflow-hidden">
          <p className="text-sm font-bold fa-gold">
            היום באקדמיה · שבוע <Iso>{spec?.week}</Iso> · אימון {spec?.role}
          </p>
          <h2 className="mt-1 text-2xl font-extrabold leading-tight">
            {rec.mode === 'recovery' ? 'התאוששות קלה' : spec?.title}
          </h2>
          <p className="mt-2 text-[15px] leading-relaxed">
            {rec.mode === 'recovery' ? 'ניידות ונשימה, בלי סיבובים ובלי שק.' : spec?.objective}
          </p>
          {rec.reason ? <p className="mt-2 rounded-xl bg-accent-soft p-3 text-sm leading-relaxed">{rec.reason}</p> : null}
          {rec.dataNote ? <p className="mt-2 text-sm leading-relaxed text-muted">{rec.dataNote}</p> : null}
          <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
            <Stat label="משך" value={rec.mode === 'recovery' ? '15 דק׳' : fmtMinutes(timeline?.totalSec ?? minutes * 60)} />
            <Stat label="ציוד" value={rec.mode === 'recovery' ? 'בלי' : timeline?.equipment.startsWith('שק') ? 'שק + כפפות' : 'צל'} />
            <Stat label="מאמץ" value={spec?.effort.split(' (')[0] ?? ''} />
          </dl>
          {rec.mode !== 'recovery' && spec ? (
            <p className="mt-3 text-sm text-muted">
              למה האימון הזה: שבוע {spec.week} — {week?.theme}. בדיקה עצמית: {spec.selfCheck}
            </p>
          ) : null}
          <div className="mt-4">
            <BigButton
              disabled={blockedBySafety}
              onClick={() =>
                go(
                  rec.mode === 'recovery'
                    ? sessionHref({ src: 'recovery' })
                    : sessionHref({ src: 'plan', w: spec?.week ?? 1, s: spec?.slot ?? 0, m: minutes, nk: kicksOff, nb: noBag }),
                )
              }
            >
              התחל אימון
            </BigButton>
          </div>
          {rec.mode === 'recovery' && spec ? (
            <button
              type="button"
              className="mt-2 min-h-12 w-full rounded-2xl text-sm font-bold text-muted underline"
              onClick={() => go(sessionHref({ src: 'plan', w: spec.week, s: spec.slot, m: 15, nk: true, nb: noBag }))}
            >
              בכל זאת: השיעור הבא בגרסה של 15 דקות
            </button>
          ) : null}
          <div className="mt-3 flex flex-wrap gap-2">
            <Chip active={lessTime} onClick={() => setLessTime((v) => !v)}>
              יש לי פחות זמן
            </Chip>
            <Chip active={noBag} onClick={() => setNoBag((v) => !v)}>
              בלי שק
            </Chip>
            <Chip active={kicksOff} onClick={() => setNoKicks((v) => !v)}>
              בלי בעיטות
            </Chip>
            <Chip active={false} onClick={() => go(sessionHref({ src: 'recovery' }))}>
              התאוששות
            </Chip>
          </div>
          {timeline?.notes.includes('substituted') ? (
            <p className="mt-2 text-sm text-muted">חלק מהקריאות הוחלפו בחלופה של ידיים בלבד לפי הפרופיל שלך.</p>
          ) : null}
        </Card>
      )}

      {next && rec.mode !== 'stop' ? (
        <Card>
          <p className="text-sm font-bold text-muted">השיעור הבא</p>
          <p className="mt-1 text-base font-extrabold">{next.title}</p>
          <p className="mt-1 text-sm text-muted">
            {next.focus
              .map((id) => getTechnique(id)?.he)
              .filter(Boolean)
              .join(' · ')}
          </p>
        </Card>
      ) : null}

      <Card>
        <p className="text-sm font-bold">כבר התחממת?</p>
        <p className="mt-1 text-sm text-muted">תרגיל הגנה של חמש דקות בצל, לחזרה מהירה.</p>
        <div className="mt-3">
          <BigButton variant="ghost" disabled={blockedBySafety} onClick={() => go(sessionHref({ src: 'defense' }))}>
            תרגיל הגנה 5 דק׳
          </BigButton>
        </div>
      </Card>

      <p className="px-1 text-sm leading-relaxed text-muted">{SOLO_NOTE}</p>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line p-2">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 text-sm font-extrabold">{value}</dd>
    </div>
  )
}
