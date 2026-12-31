import { useEffect, useState } from 'react'
import { ConfirmDialog } from '../../components/ui'
import { addDays, startOfWeek, toDayKey } from '../../lib/format'
import { getTechnique } from '../catalog'
import { SESSIONS, WEEKS, getSessionSpec } from '../curriculum'
import { computeXp, deleteSession, listSessions, loadCustomCombos, loadFavorites, type FightSessionRecord } from '../store'
import { BigButton, Card, Chip, Iso, fmtClock, useFightProfile } from './shared'

const ANSWER: Record<string, string> = { yes: 'כן', partly: 'חלקית', no: 'לא' }

export function FightProgressScreen() {
  const { profile, loaded, save } = useFightProfile()
  const [sessions, setSessions] = useState<FightSessionRecord[]>([])
  const [toDelete, setToDelete] = useState<FightSessionRecord | null>(null)
  const reload = () => void listSessions().then(setSessions).catch(() => undefined)
  useEffect(reload, [])
  if (!loaded) return <p className="p-4 text-sm text-muted">טוען…</p>

  const weekStart = toDayKey(startOfWeek(new Date()))
  const thisWeek = sessions.filter((s) => s.date >= weekStart)
  const weeks = Array.from({ length: 6 }, (_, i) => {
    const start = toDayKey(addDays(startOfWeek(new Date()), -7 * (5 - i)))
    const end = toDayKey(addDays(startOfWeek(new Date()), -7 * (4 - i)))
    const list = sessions.filter((s) => s.date >= start && s.date < end)
    return { start, count: list.length, minutes: Math.floor(list.reduce((a, s) => a + s.practicedSec, 0) / 60) }
  })
  const maxMin = Math.max(1, ...weeks.map((w) => w.minutes))
  const efforts = sessions.filter((s) => s.effort !== null).slice(0, 10)
  const avgEffort = efforts.length ? (efforts.reduce((a, s) => a + (s.effort ?? 0), 0) / efforts.length).toFixed(1) : null
  const exposure = new Map<string, number>()
  for (const s of sessions) {
    if (!s.planRef) continue
    for (const id of getSessionSpec(s.planRef.week, s.planRef.slot)?.focus ?? []) exposure.set(id, (exposure.get(id) ?? 0) + 1)
  }
  const xp = computeXp(sessions)

  const exportData = async () => {
    const data = {
      format: 'fight-academy-export',
      version: 1,
      exportedAt: new Date().toISOString(),
      profile,
      sessions,
      favorites: await loadFavorites(),
      customCombos: await loadCustomCombos(),
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `fight-academy-export-${toDayKey(new Date())}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-3">
      <Card>
        <p className="text-sm font-bold fa-gold">השבוע</p>
        <p className="mt-1 text-2xl font-extrabold">
          <Iso>{thisWeek.length}</Iso> אימונים · <Iso>{Math.floor(thisWeek.reduce((a, s) => a + s.practicedSec, 0) / 60)}</Iso> דק׳ תרגול בפועל
        </p>
        <p className="mt-1 text-sm text-muted">יעד: {profile.days} אימונים בשבוע. מנוחה לא מורידה דבר.</p>
      </Card>

      <Card>
        <p className="text-sm font-bold">דקות תרגול בפועל — 6 שבועות</p>
        <div className="mt-3 flex h-28 items-end gap-2" dir="ltr" aria-label="גרף דקות לפי שבוע">
          {weeks.map((w) => (
            <div key={w.start} className="flex flex-1 flex-col items-center gap-1">
              <div className="w-full rounded-t-md bg-[var(--fa-gold)]" style={{ height: `${(w.minutes / maxMin) * 80 + 2}px` }} title={`${w.minutes}`} />
              <span className="text-[10px] text-muted tabular-nums">{w.minutes}</span>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <p className="text-sm font-bold">רמת פעילות באפליקציה</p>
        <p className="mt-1 text-xl font-extrabold">
          רמה <Iso>{xp.level}</Iso> · {xp.band} · <Iso>{xp.xp}</Iso> XP
        </p>
        <p className="mt-1 text-sm text-muted">
          הרמה משקפת פעילות ורפלקציה באפליקציה בלבד — לא הסמכה, לא אישור רפואי ולא פתיחה של טכניקות חסומות.
        </p>
        {avgEffort ? <p className="mt-2 text-sm">מאמץ נתפס ממוצע (10 אחרונים): {avgEffort} מתוך 10</p> : null}
      </Card>

      <Card>
        <p className="text-sm font-bold">חשיפה למיומנויות (לפי אימוני התוכנית)</p>
        {exposure.size === 0 ? <p className="mt-1 text-sm text-muted">עוד אין נתונים.</p> : null}
        <div className="mt-2 flex flex-wrap gap-1.5">
          {[...exposure.entries()].map(([id, n]) => (
            <span key={id} className="rounded-full border border-line px-3 py-1.5 text-sm">
              {getTechnique(id)?.he} · <Iso>{n}</Iso>
            </span>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">אלה קריאות מתוכננות שנחשפת אליהן, לא חזרות שנספרו בפועל.</p>
      </Card>

      <Card>
        <p className="text-sm font-bold">מיקום בתוכנית</p>
        <p className="mt-1 text-sm text-muted">
          שבוע {profile.plan.week} — {WEEKS[profile.plan.week - 1]?.theme}. אפשר לחזור לשבוע קודם בכל עת, או לעבור קדימה אם השליטה טובה.
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {WEEKS.map((w) => (
            <Chip key={w.week} active={w.week === profile.plan.week} onClick={() => void save({ ...profile, plan: { ...profile.plan, week: w.week, slot: 0 } })}>
              {String(w.week)}
            </Chip>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">{SESSIONS.length} אימונים בתוכנית. שינוי שבוע לא פותח טכניקות חסומות בפרופיל.</p>
      </Card>

      <Card>
        <p className="text-sm font-bold">היסטוריה</p>
        {sessions.length === 0 ? <p className="mt-1 text-sm text-muted">עוד אין אימונים. האימון הראשון יופיע כאן.</p> : null}
        <ul className="mt-2 space-y-2">
          {sessions.slice(0, 30).map((s) => (
            <li key={s.id} className="rounded-xl border border-line p-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-bold">{s.title}</p>
                  <p className="text-xs text-muted">
                    <Iso>{s.date}</Iso> · {s.status === 'completed' ? 'הושלם' : 'הסתיים מוקדם'} · <Iso>{fmtClock(s.practicedSec)}</Iso> מתוך{' '}
                    <Iso>{fmtClock(s.plannedSec)}</Iso> · סיבובים <Iso>{`${s.roundsCompleted}/${s.roundsPlanned}`}</Iso>
                  </p>
                  {s.selfChecks[0] ? (
                    <p className="text-xs text-muted">
                      {s.selfChecks[0].question} — {ANSWER[s.selfChecks[0].answer]}
                    </p>
                  ) : null}
                  {s.notes ? <p className="text-xs">{s.notes}</p> : null}
                </div>
                <button type="button" className="min-h-12 shrink-0 px-2 text-sm font-bold text-danger" onClick={() => setToDelete(s)}>
                  מחיקה
                </button>
              </div>
            </li>
          ))}
        </ul>
      </Card>

      <BigButton variant="ghost" onClick={() => void exportData()}>
        ייצוא נתוני האקדמיה (JSON)
      </BigButton>
      <p className="text-xs text-muted">גיבוי מלא של כל האפליקציה (כולל האקדמיה) נמצא בהגדרות → גיבוי.</p>

      <ConfirmDialog
        open={toDelete !== null}
        title="למחוק את האימון?"
        body="הרשומה תימחק מההיסטוריה ומהנקודות. אי אפשר לבטל."
        confirmLabel="מחיקה"
        danger
        onConfirm={() => {
          const s = toDelete
          setToDelete(null)
          if (s) void deleteSession(s.id).then(reload)
        }}
        onCancel={() => setToDelete(null)}
      />
    </div>
  )
}
