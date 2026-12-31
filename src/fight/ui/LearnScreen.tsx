import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { TECHNIQUES, getTechnique, sideLabel, NUMBER_LEGEND, type Technique } from '../catalog'
import { CATEGORY_LABELS, DRILLS, drillLabel, type DrillCategory } from '../drills'
import { checkTechnique, effectiveStance, REASON_TEXT, validateSequence } from '../safety'
import { listSessions, loadFavorites, toggleFavorite } from '../store'
import { Card, Chip, Iso, ReviewBadge, SOLO_NOTE, go, useFightProfile } from './shared'
import { sessionHref } from './TodayScreen'

const Technique3D = lazy(() => import('./Technique3D').then((m) => ({ default: m.Technique3D })))

type Group = 'all' | 'strikes' | 'defense' | 'footwork' | 'thai' | 'fitness'
const GROUPS: { id: Group; label: string; test: (t: Technique) => boolean }[] = [
  { id: 'all', label: 'הכול', test: () => true },
  { id: 'strikes', label: 'מכות', test: (t) => t.kind === 'punch' },
  { id: 'defense', label: 'הגנה', test: (t) => t.kind === 'defense' || t.kind === 'guard' || t.kind === 'cue' },
  { id: 'footwork', label: 'רגליים וטווח', test: (t) => t.kind === 'footwork' || t.kind === 'stance' },
  { id: 'thai', label: 'מואי תאי', test: (t) => t.discipline.includes('muaythai') },
  { id: 'fitness', label: 'כוח וניידות', test: (t) => t.discipline.includes('fitness') },
]

export function LearnScreen() {
  const { profile, loaded } = useFightProfile()
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState<Group>('all')
  const [level, setLevel] = useState<0 | 1 | 2 | 3>(0)
  const [onlyFav, setOnlyFav] = useState(false)
  const [favorites, setFavorites] = useState<string[]>([])
  const [recent, setRecent] = useState<string[]>([])
  const [showDrills, setShowDrills] = useState<DrillCategory | null>(null)

  useEffect(() => {
    void loadFavorites().then(setFavorites).catch(() => undefined)
    void listSessions()
      .then((s) => setRecent([...new Set(s.slice(0, 5).map((x) => x.title))]))
      .catch(() => undefined)
  }, [])

  const list = useMemo(() => {
    const q = query.trim().toLowerCase()
    return TECHNIQUES.filter((t) => GROUPS.find((g) => g.id === group)?.test(t))
      .filter((t) => !level || t.level === level)
      .filter((t) => !onlyFav || favorites.includes(t.id))
      .filter((t) => !q || t.he.includes(q) || t.en.toLowerCase().includes(q) || t.spoken.includes(q))
  }, [query, group, level, onlyFav, favorites])

  if (!loaded) return <p className="p-4 text-sm text-muted">טוען…</p>
  const stance = effectiveStance(profile)

  return (
    <div className="space-y-3">
      <label className="block">
        <span className="sr-only">חיפוש</span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="חיפוש: ג׳אב, slip, צעד…"
          className="min-h-12 w-full rounded-2xl border border-line bg-surface px-4 text-base"
        />
      </label>
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        {GROUPS.map((g) => (
          <Chip key={g.id} active={group === g.id} onClick={() => setGroup(g.id)}>
            <span className="whitespace-nowrap">{g.label}</span>
          </Chip>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {([0, 1, 2, 3] as const).map((l) => (
          <Chip key={l} active={level === l} onClick={() => setLevel(l)}>
            {l === 0 ? 'כל הרמות' : `רמה ${l}`}
          </Chip>
        ))}
        <Chip active={onlyFav} onClick={() => setOnlyFav((v) => !v)}>
          מועדפים
        </Chip>
      </div>
      {recent.length > 0 ? <p className="text-sm text-muted">תרגול אחרון: {recent.join(' · ')}</p> : null}

      <ul className="space-y-2">
        {list.map((t) => {
          const eligible = checkTechnique(t.id, profile, { context: 'shadow', week: profile.plan.week })
          return (
            <li key={t.id}>
              <button type="button" onClick={() => go(`learn/${t.id}`)} className="card flex min-h-16 w-full items-center gap-3 p-3 text-start">
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-extrabold">
                    {t.he} {t.number ? <span className="fa-gold">({t.number})</span> : null}
                  </span>
                  <span className="block text-sm text-muted">
                    <Iso>{t.en}</Iso>
                    {t.side === 'lead' || t.side === 'rear' ? ` · ${sideLabel(t.side, stance)}` : ''} · רמה {t.level}
                  </span>
                </span>
                <span className="shrink-0 text-end text-xs">
                  {t.clip ? <span className="block text-accent">תלת־ממד</span> : <span className="block text-muted">טקסט</span>}
                  {!eligible.ok ? <span className="block text-muted">{eligible.reason === 'not-learned-yet' ? `משבוע ${t.introWeek}` : 'חסום'}</span> : null}
                  {favorites.includes(t.id) ? <span className="block fa-gold">★</span> : null}
                </span>
              </button>
            </li>
          )
        })}
        {list.length === 0 ? <li className="p-4 text-sm text-muted">לא נמצאו טכניקות.</li> : null}
      </ul>

      <Card>
        <p className="text-base font-extrabold">תרגילים וקומבינציות</p>
        <p className="mt-1 text-sm text-muted">{DRILLS.length} פריטים מקוריים בשמונה קטגוריות. חסומים לפי הפרופיל מסומנים.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {(Object.keys(CATEGORY_LABELS) as DrillCategory[]).map((c) => (
            <Chip key={c} active={showDrills === c} onClick={() => setShowDrills(showDrills === c ? null : c)}>
              {CATEGORY_LABELS[c]}
            </Chip>
          ))}
        </div>
        {showDrills ? (
          <ul className="mt-3 space-y-1.5">
            {DRILLS.filter((d) => d.category === showDrills).map((d) => {
              const ok = validateSequence(d.seq, profile, { context: 'shadow', week: null }).ok
              return (
                <li key={d.id} className="flex items-center gap-2 rounded-xl border border-line p-2">
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="text-muted">
                      <Iso>{d.id}</Iso>
                    </span>{' '}
                    {drillLabel(d)}
                  </span>
                  {ok ? (
                    <button
                      type="button"
                      className="min-h-12 shrink-0 rounded-full border border-line px-3 text-sm font-bold"
                      onClick={() => go(sessionHref({ src: 'custom', c: d.seq.join(','), r: 2, ctx: 'shadow', t: drillLabel(d).slice(0, 50) }))}
                    >
                      תרגול
                    </button>
                  ) : (
                    <span className="shrink-0 text-xs text-muted">חסום</span>
                  )}
                </li>
              )
            })}
          </ul>
        ) : null}
      </Card>

      <Card>
        <p className="text-sm font-bold">סימון מספרים (אופציונלי)</p>
        <p className="mt-1 text-sm text-muted">
          {NUMBER_LEGEND.map((n) => `${n.number} = ${n.he}`).join(' · ')}. לבעיטות ולהגנות אין מספרים.
        </p>
      </Card>
    </div>
  )
}

const DEFENSE_FORMAT = [
  'רואים אות מוכר של מכה נכנסת בהילוך איטי. אפשר לעצור רגע לפני ההחלטה.',
  'מבינים את הטווח, מה המגן רואה, תגובה שמרנית אחת — ומתי היא עלולה להיכשל.',
  'מסתכלים על הרגליים, הגארד, הראש והחזרה משתי זוויות מצלמה.',
  'מתרגלים לאט בצל: קודם חזרות צפויות, אחר כך בחירה משתיים, ורק אז אקראי.',
  'עונים על שאלה אחת ספציפית ונשמרת כדיווח עצמי.',
]

export function TechniqueScreen({ id }: { id: string }) {
  const { profile, loaded } = useFightProfile()
  const [favorites, setFavorites] = useState<string[]>([])
  useEffect(() => {
    void loadFavorites().then(setFavorites).catch(() => undefined)
  }, [])
  const t = getTechnique(id)
  if (!loaded) return <p className="p-4 text-sm text-muted">טוען…</p>
  if (!t) return <p className="p-4">טכניקה לא מוכרת — לא זמינה.</p>
  const stance = effectiveStance(profile)
  const shadow = checkTechnique(t.id, profile, { context: 'shadow', week: profile.plan.week })
  const bag = checkTechnique(t.id, profile, { context: 'bag', week: profile.plan.week })
  const practice = DRILLS.filter((d) => d.seq.includes(t.id) && validateSequence(d.seq, profile, { context: 'shadow', week: null }).ok).slice(0, 4)
  const isDefense = t.kind === 'defense'

  return (
    <div className="space-y-3">
      <button type="button" onClick={() => go('learn')} className="fa-tap text-sm font-bold text-muted">
        <span aria-hidden="true" className="inline-block rtl:rotate-180">←</span> לימוד
      </button>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold leading-tight">
            {t.he} {t.number ? <span className="fa-gold">({t.number})</span> : null}
          </h1>
          <p className="text-sm text-muted">
            <Iso>{t.en}</Iso>
            {t.side === 'lead' || t.side === 'rear' ? ` · יד/רגל ${sideLabel(t.side, stance)}` : ''}
          </p>
        </div>
        <button
          type="button"
          className="fa-tap rounded-full border border-line text-xl"
          aria-pressed={favorites.includes(t.id)}
          aria-label="מועדף"
          onClick={() => void toggleFavorite(t.id).then(setFavorites)}
        >
          <span className={favorites.includes(t.id) ? 'fa-gold' : 'text-muted'}>★</span>
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        <ReviewBadge status={t.review} />
        <span className="rounded-full border border-line px-2.5 py-1 text-[11px] font-bold text-muted">רמה {t.level} · שבוע {t.introWeek > 12 ? '—' : t.introWeek}</span>
      </div>
      {!shadow.ok ? <p className="rounded-2xl border border-danger/40 p-3 text-sm">{REASON_TEXT[shadow.reason]}</p> : null}
      {shadow.ok && !bag.ok && bag.reason === 'shadow-only' ? <p className="text-sm text-muted">{REASON_TEXT['shadow-only']}</p> : null}

      {t.clip && shadow.ok ? (
        <Suspense fallback={<p className="p-4 text-sm text-muted">טוען תלת־ממד…</p>}>
          <Technique3D clipId={t.clip} stance={stance} allowBag={bag.ok} defense={isDefense} />
        </Suspense>
      ) : t.clip ? null : (
        <p className="rounded-2xl border border-line p-3 text-sm text-muted">אין עדיין הדגמת תלת־ממד לטכניקה הזו — שיעור טקסט בלבד.</p>
      )}

      <Card>
        <p className="text-base font-extrabold">שלבי ביצוע</p>
        <ol className="mt-2 list-decimal space-y-1.5 ps-5 text-[15px] leading-relaxed">
          {t.steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
        <p className="mt-3 text-sm">
          <span className="font-bold text-danger">טעות נפוצה: </span>
          {t.error}
        </p>
        <p className="mt-1 text-sm">
          <span className="font-bold fa-gold">תיקון: </span>
          {t.correction}
        </p>
        <p className="mt-3 text-sm font-bold">בדיקה עצמית: {t.selfCheck}</p>
        {t.context ? <p className="mt-2 text-sm text-muted">{t.context}</p> : null}
      </Card>

      {isDefense ? (
        <Card>
          <p className="text-base font-extrabold">מבנה שיעור הגנה</p>
          <ol className="mt-2 list-decimal space-y-1 ps-5 text-sm leading-relaxed">
            {DEFENSE_FORMAT.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          <p className="mt-2 text-sm text-muted">בתצוגת "יריב וירטואלי" המכה הנכנסת מסונכרנת עם התגובה. השק לא יכול לאשר התחמקות מוצלחת.</p>
        </Card>
      ) : null}

      {t.prerequisites.length > 0 ? (
        <Card>
          <p className="text-sm font-bold">דרישות קודמות</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {t.prerequisites.map((p) => (
              <button key={p} type="button" onClick={() => go(`learn/${p}`)} className="min-h-12 rounded-full border border-line px-3 text-sm font-bold">
                {getTechnique(p)?.he}
              </button>
            ))}
          </div>
        </Card>
      ) : null}

      {practice.length > 0 ? (
        <Card>
          <p className="text-sm font-bold">תרגול עם הטכניקה</p>
          <ul className="mt-2 space-y-1.5">
            {practice.map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  className="min-h-12 w-full rounded-xl border border-line px-3 text-start text-sm"
                  onClick={() => go(sessionHref({ src: 'custom', c: d.seq.join(','), r: 2, ctx: 'shadow', t: t.he }))}
                >
                  {drillLabel(d)}
                </button>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <p className="text-xs leading-relaxed text-muted">{t.reference}</p>
      <p className="text-xs leading-relaxed text-muted">{SOLO_NOTE}</p>
    </div>
  )
}
