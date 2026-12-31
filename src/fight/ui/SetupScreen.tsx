import { useEffect, useState } from 'react'
import type { FightProfile } from '../safety'
import { BigButton, Card, Chip, go, useFightProfile } from './shared'

function Row<T extends string | number>({
  title,
  hint,
  value,
  options,
  onChange,
}: {
  title: string
  hint?: string
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
}) {
  return (
    <Card>
      <p className="text-base font-extrabold">{title}</p>
      {hint ? <p className="mt-1 text-sm leading-relaxed text-muted">{hint}</p> : null}
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={title}>
        {options.map((o) => (
          <Chip key={String(o.value)} active={value === o.value} onClick={() => onChange(o.value)}>
            {o.label}
          </Chip>
        ))}
      </div>
    </Card>
  )
}

function Check({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: string }) {
  return (
    <label className="flex min-h-12 items-center gap-3 text-[15px]">
      <input type="checkbox" className="size-6 accent-[var(--app-accent)]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  )
}

export function SetupScreen() {
  const { profile, loaded, save } = useFightProfile()
  const [draft, setDraft] = useState<FightProfile>(profile)
  useEffect(() => setDraft(profile), [profile])
  const set = (patch: Partial<FightProfile>) => setDraft((d) => ({ ...d, ...patch }))

  if (!loaded) return <p className="p-4 text-sm text-muted">טוען…</p>

  const finish = async () => {
    await save({ ...draft, setupDone: true })
    go('')
  }

  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-extrabold">הפרופיל שלך</h1>
      <p className="text-sm leading-relaxed text-muted">
        אפשר לדלג על כל שאלה. ההגדרות קובעות אילו טכניקות מותרות בכל מקום באפליקציה: בתוכנית, בקריאות אקראיות,
        בקומבינציות שלך ובאתגרים.
      </p>

      <Row
        title="עמידה"
        hint="אורתודוקס: רגל שמאל קדימה. סאות׳פאו: רגל ימין קדימה. לא קובעים לפי יד דומיננטית בלבד — אם לא בטוח, נסה את שתיהן בתצוגת התלת־ממד."
        value={draft.stance}
        options={[
          { value: 'orthodox', label: 'אורתודוקס' },
          { value: 'southpaw', label: 'סאות׳פאו' },
          { value: 'unsure', label: 'לא בטוח' },
        ]}
        onChange={(stance) => set({ stance })}
      />
      {draft.stance === 'unsure' ? (
        <Row
          title="עמידה לתרגול בינתיים"
          value={draft.previewStance}
          options={[
            { value: 'orthodox', label: 'אורתודוקס' },
            { value: 'southpaw', label: 'סאות׳פאו' },
          ]}
          onChange={(previewStance) => set({ previewStance })}
        />
      ) : null}

      <Row
        title="מקום פנוי"
        hint="קטן: פחות משני מטרים לכל כיוון."
        value={draft.space}
        options={[
          { value: 'small', label: 'קטן' },
          { value: 'medium', label: 'בינוני' },
          { value: 'large', label: 'גדול' },
        ]}
        onChange={(space) => set({ space })}
      />

      <Row
        title="שק תלוי"
        value={draft.hasBag ? 'yes' : 'no'}
        options={[
          { value: 'yes', label: 'יש שק תלוי' },
          { value: 'no', label: 'אין שק' },
        ]}
        onChange={(v) => set({ hasBag: v === 'yes' })}
      />

      <Card>
        <p className="text-base font-extrabold">כאב או מגבלה</p>
        <p className="mt-1 text-sm text-muted">סימון ברך או גב מסתיר בעיטות, ברכיים וצ׳קים. אין כאן אבחון רפואי.</p>
        <div className="mt-2">
          {(
            [
              ['shoulder', 'כתף'],
              ['knee', 'ברך'],
              ['back', 'גב'],
              ['ankle', 'קרסול'],
            ] as const
          ).map(([key, label]) => (
            <Check
              key={key}
              checked={draft.limitations[key]}
              onChange={(v) => set({ limitations: { ...draft.limitations, [key]: v } })}
            >
              {label}
            </Check>
          ))}
        </div>
      </Card>

      <Card>
        <p className="text-base font-extrabold">בעיטה אמצעית (אופציונלי)</p>
        <p className="mt-1 text-sm leading-relaxed text-muted">
          כבוי כברירת מחדל. נפתח רק אם כל ארבעת הסימונים מסומנים. בעיטות נמוכות לא נכללות (השק גבוה מדי) ובעיטות
          גבוהות חסומות תמיד.
        </p>
        <div className="mt-2">
          <Check checked={draft.middleKick.comfortable} onChange={(v) => set({ middleKick: { ...draft.middleKick, comfortable: v } })}>
            זה נוח לי, בלי לכפות גובה
          </Check>
          <Check checked={draft.middleKick.learned} onChange={(v) => set({ middleKick: { ...draft.middleKick, learned: v } })}>
            למדתי את התנועה (למשל אצל מאמן)
          </Check>
          <Check
            checked={draft.middleKick.bagAreaSuitable}
            onChange={(v) => set({ middleKick: { ...draft.middleKick, bagAreaSuitable: v } })}
          >
            שטח המגע בשק בגובה מתאים, לא קצה קשה
          </Check>
          <Check checked={draft.middleKick.spaceClear} onChange={(v) => set({ middleKick: { ...draft.middleKick, spaceClear: v } })}>
            השטח סביבי פנוי
          </Check>
        </div>
      </Card>

      <Row
        title="משך אימון רגיל"
        hint="למתחילים מומלץ 20–35 דקות."
        value={draft.minutes}
        options={[15, 20, 30, 45, 60].map((m) => ({ value: m as FightProfile['minutes'], label: `${m} דק׳` }))}
        onChange={(minutes) => set({ minutes })}
      />
      <Row
        title="אימונים בשבוע"
        value={draft.days}
        options={[2, 3, 4].map((d) => ({ value: d, label: String(d) }))}
        onChange={(days) => set({ days })}
      />
      <Row
        title="קצב קריאות"
        value={draft.tempo}
        options={[
          { value: 'slow', label: 'לימוד איטי' },
          { value: 'normal', label: 'תרגול רגיל' },
          { value: 'fast', label: 'שליפה מהירה' },
        ]}
        onChange={(tempo) => set({ tempo })}
      />
      <Row
        title="קול"
        value={draft.sound.voice ? 'voice' : 'tones'}
        options={[
          { value: 'voice', label: 'קול + פעמונים' },
          { value: 'tones', label: 'פעמונים וכתוביות בלבד' },
        ]}
        onChange={(v) => set({ sound: { ...draft.sound, voice: v === 'voice' } })}
      />
      <Row
        title="ספירה לאחור לכפפות"
        value={draft.gloveCountdownSec}
        options={[0, 10, 20, 30].map((s) => ({ value: s as FightProfile['gloveCountdownSec'], label: s === 0 ? 'בלי' : `${s} שנ׳` }))}
        onChange={(gloveCountdownSec) => set({ gloveCountdownSec })}
      />

      <div className="sticky bottom-3 pt-2">
        <BigButton onClick={() => void finish()}>שמירה</BigButton>
      </div>
    </div>
  )
}
