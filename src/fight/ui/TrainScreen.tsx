import { useEffect, useState } from 'react'
import { TECHNIQUES, getTechnique } from '../catalog'
import { DRILLS, sequenceLabel } from '../drills'
import { problemText, validateSequence, MAX_SEQUENCE } from '../safety'
import { loadCustomCombos, saveCustomCombos, type CustomCombo } from '../store'
import { createId } from '../../lib/id'
import { BigButton, Card, Chip, go, useFightProfile } from './shared'
import { sessionHref } from './TodayScreen'

export function TrainScreen() {
  const { profile, loaded } = useFightProfile()
  const [seq, setSeq] = useState<string[]>([])
  const [name, setName] = useState('')
  const [combos, setCombos] = useState<CustomCombo[]>([])
  const [rounds, setRounds] = useState(3)
  const [context, setContext] = useState<'shadow' | 'bag'>('shadow')

  useEffect(() => {
    void loadCustomCombos().then(setCombos).catch(() => undefined)
  }, [])
  if (!loaded) return <p className="p-4 text-sm text-muted">טוען…</p>

  const ctx = context === 'bag' && profile.hasBag ? 'bag' : 'shadow'
  const opts = { context: ctx, week: profile.plan.week } as const
  const palette = TECHNIQUES.filter((t) => t.kind !== 'strength' && t.kind !== 'mobility' && t.kind !== 'cue').filter((t) =>
    validateSequence([t.id, 'guard-return'], profile, opts).ok || ['guard-return', 'reset-stance', 'step-back', 'angle-exit', 'pivot'].includes(t.id),
  )
  const result = seq.length ? validateSequence(seq, profile, opts) : null

  const eligible = (category: string) =>
    DRILLS.filter((d) => d.category === category && validateSequence(d.seq, profile, opts).ok)
      .slice(0, 8)
      .map((d) => d.seq.join(','))
      .join(';')

  const saveCombo = async () => {
    if (!result?.ok) return
    const next = [...combos, { id: createId('combo'), name: name.trim() || sequenceLabel(seq), seq, createdAt: new Date().toISOString() }]
    await saveCustomCombos(next)
    setCombos(next)
    setSeq([])
    setName('')
  }
  const removeCombo = async (id: string) => {
    const next = combos.filter((c) => c.id !== id)
    await saveCustomCombos(next)
    setCombos(next)
  }
  const validCombos = combos.filter((c) => validateSequence(c.seq, profile, opts).ok)

  return (
    <div className="space-y-3">
      <Card>
        <p className="text-base font-extrabold">התחלה מהירה</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <BigButton onClick={() => go(sessionHref({ src: 'plan', w: profile.plan.week, s: profile.plan.slot, m: profile.minutes }))}>
            אימון התוכנית
          </BigButton>
          <BigButton variant="ghost" onClick={() => go(sessionHref({ src: 'defense' }))}>
            הגנה בלבד
          </BigButton>
          <BigButton variant="ghost" onClick={() => go(sessionHref({ src: 'custom', c: eligible('boxing'), r: 3, ctx: 'shadow', t: 'צל חופשי' }))}>
            צל
          </BigButton>
          <BigButton
            variant="ghost"
            disabled={!profile.hasBag}
            onClick={() => go(sessionHref({ src: 'custom', c: eligible('boxing'), r: 3, ctx: 'bag', t: 'סבבי שק' }))}
          >
            שק
          </BigButton>
          <BigButton variant="ghost" onClick={() => go(sessionHref({ src: 'custom', c: eligible('footwork'), r: 2, ctx: 'shadow', t: 'עבודת רגליים' }))}>
            רגליים
          </BigButton>
          <BigButton variant="ghost" onClick={() => go(sessionHref({ src: 'recovery' }))}>
            התאוששות
          </BigButton>
        </div>
        <p className="mt-2 text-sm text-muted">סבבים חופשיים לא כוללים חימום — התחמם קודם, או התחל באימון התוכנית.</p>
      </Card>

      <Card>
        <p className="text-base font-extrabold">בונה קומבינציות</p>
        <p className="mt-1 text-sm text-muted">
          רק טכניקות שמותרות לפרופיל שלך מוצגות. כל רצף חייב להסתיים בחזרה לגארד, איפוס או יציאה. עד {MAX_SEQUENCE} פעולות.
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Chip active={context === 'shadow'} onClick={() => setContext('shadow')}>
            צל
          </Chip>
          <Chip active={context === 'bag'} onClick={() => setContext('bag')}>
            שק
          </Chip>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {palette.map((t) => (
            <button
              key={t.id}
              type="button"
              disabled={seq.length >= MAX_SEQUENCE}
              onClick={() => setSeq((s) => [...s, t.id])}
              className="min-h-12 rounded-full border border-line bg-surface px-3 text-sm font-bold disabled:opacity-40"
            >
              {t.he}
            </button>
          ))}
        </div>
        <div className="mt-3 min-h-12 rounded-2xl border border-dashed border-line p-3 text-[15px]" aria-live="polite">
          {seq.length ? sequenceLabel(seq) : 'הקש על טכניקות כדי לבנות רצף.'}
        </div>
        {result && !result.ok ? (
          <ul className="mt-2 space-y-1 text-sm text-danger">
            {result.problems.map((p, i) => (
              <li key={i}>{problemText(p)}</li>
            ))}
            {result.substitute ? <li className="text-ink">חלופה תקינה: {sequenceLabel(result.substitute)}</li> : null}
          </ul>
        ) : null}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <BigButton variant="ghost" onClick={() => setSeq((s) => s.slice(0, -1))} disabled={!seq.length}>
            הסר אחרון
          </BigButton>
          <BigButton variant="ghost" onClick={() => setSeq([])} disabled={!seq.length}>
            ניקוי
          </BigButton>
        </div>
        <label className="mt-3 block text-sm font-bold" htmlFor="fa-combo-name">
          שם (אופציונלי)
        </label>
        <input
          id="fa-combo-name"
          value={name}
          maxLength={40}
          onChange={(e) => setName(e.target.value)}
          className="mt-1 min-h-12 w-full rounded-2xl border border-line bg-surface px-3"
        />
        <div className="mt-3">
          <BigButton onClick={() => void saveCombo()} disabled={!result?.ok}>
            שמירת קומבינציה
          </BigButton>
        </div>
      </Card>

      <Card>
        <p className="text-base font-extrabold">הקומבינציות שלי</p>
        {combos.length === 0 ? <p className="mt-1 text-sm text-muted">עוד אין קומבינציות שמורות.</p> : null}
        <ul className="mt-2 space-y-1.5">
          {combos.map((c) => {
            const ok = validateSequence(c.seq, profile, opts)
            return (
              <li key={c.id} className="rounded-xl border border-line p-2">
                <p className="text-sm font-bold">{c.name}</p>
                <p className="text-sm text-muted">{c.seq.map((id) => getTechnique(id)?.he ?? 'לא זמין').join(' · ')}</p>
                {!ok.ok ? (
                  <p className="mt-1 text-sm text-danger">
                    לא זמין כרגע: {ok.problems.map(problemText).join(' ')}
                    {ok.substitute ? ` חלופה: ${sequenceLabel(ok.substitute)}` : ''}
                  </p>
                ) : null}
                <button type="button" className="mt-1 min-h-12 text-sm font-bold text-danger" onClick={() => void removeCombo(c.id)}>
                  מחיקה
                </button>
              </li>
            )
          })}
        </ul>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-sm font-bold">סיבובים:</span>
          {[1, 2, 3, 4].map((n) => (
            <Chip key={n} active={rounds === n} onClick={() => setRounds(n)}>
              {String(n)}
            </Chip>
          ))}
        </div>
        <div className="mt-3">
          <BigButton
            disabled={validCombos.length === 0}
            onClick={() => go(sessionHref({ src: 'custom', c: validCombos.map((c) => c.seq.join(',')).join(';'), r: rounds, ctx, t: 'הקומבינציות שלי' }))}
          >
            התחל סבבים עם הקומבינציות שלי
          </BigButton>
        </div>
      </Card>
    </div>
  )
}
