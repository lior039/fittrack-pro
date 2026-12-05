import { useState } from 'react'
import { useI18n } from '../i18n/I18nProvider'
import { useSettings } from '../state/SettingsProvider'
import { navigate } from '../navigation'
import { Button, ProgressBar, Sheet, NumberField, Toast, EmptyState, Segmented } from '../components/ui'
import { BowlIcon, CameraIcon, PlusIcon, TrashIcon } from '../components/icons'
import { listDiary, saveDiaryEntry, deleteDiaryEntry } from '../db/nutrition'
import { useAsyncData } from '../hooks/useAsyncData'
import { sumNutrients, copyEntryToDate, quickEntry, isDuplicateEntry } from '../lib/nutrition'
import { addDays, toDayKey } from '../lib/format'
import { setPendingMeal } from '../lib/pendingMeal'
import type { DiaryEntry, NutrientKey } from '../db/types'
import type { Dictionary } from '../i18n/he'

const MEAL_KEYS: Record<string, keyof Dictionary['nutrition']> = {
  breakfast: 'breakfast',
  lunch: 'lunch',
  dinner: 'dinner',
  snacks: 'snacks',
}

export function mealLabel(meal: string, t: Dictionary): string {
  const key = MEAL_KEYS[meal]
  if (key) return t.nutrition[key] as string
  return meal
}

export function NutritionScreen() {
  const { t, formatNumber } = useI18n()
  const { settings } = useSettings()
  const [date, setDate] = useState(() => toDayKey(new Date()))
  const { data: entries, reload } = useAsyncData<DiaryEntry[]>(() => listDiary(date), [])
  const [toast, setToast] = useState<string | null>(null)
  const [quick, setQuick] = useState(false)
  const [quickMeal, setQuickMeal] = useState<string>(settings.mealCategories[0] ?? 'breakfast')
  const [quickKcal, setQuickKcal] = useState<number | null>(null)
  const [quickProtein, setQuickProtein] = useState<number | null>(null)
  const [quickCarbs, setQuickCarbs] = useState<number | null>(null)
  const [quickFat, setQuickFat] = useState<number | null>(null)
  const [quickName, setQuickName] = useState('')

  // The date changes through a state setter, so reload explicitly.
  const changeDate = (next: string) => {
    setDate(next)
    window.setTimeout(reload, 0)
  }

  const totals = sumNutrients(entries)
  const goal = settings.goals
  const kcal = totals.totals.kcal ?? 0
  const ratio = goal.trackCalories && goal.calories > 0 ? kcal / goal.calories : 0

  const addQuick = async () => {
    if (quickKcal === null) return
    const entry = quickEntry(
      { kcal: quickKcal, protein: quickProtein, carbs: quickCarbs, fat: quickFat },
      quickMeal,
      date,
      quickName.trim() || t.nutrition.quickAdd,
    )
    if (isDuplicateEntry(entry, entries)) {
      setToast(t.nutrition.duplicate)
      return
    }
    await saveDiaryEntry(entry)
    setQuick(false)
    setQuickKcal(null)
    setQuickProtein(null)
    setQuickCarbs(null)
    setQuickFat(null)
    setQuickName('')
    reload()
    setToast(t.nutrition.added)
  }

  const copyYesterday = async () => {
    const yesterday = await listDiary(toDayKey(addDays(new Date(`${date}T12:00:00`), -1)))
    if (yesterday.length === 0) {
      setToast(t.nutrition.emptyDay)
      return
    }
    let copied = 0
    for (const entry of yesterday) {
      const copy = copyEntryToDate(entry, date)
      if (isDuplicateEntry(copy, entries)) continue
      await saveDiaryEntry(copy)
      copied += 1
    }
    reload()
    setToast(copied > 0 ? t.nutrition.copied : t.nutrition.duplicate)
  }

  const removeEntry = async (entry: DiaryEntry) => {
    await deleteDiaryEntry(entry.id)
    reload()
    setToast(t.nutrition.entryDeleted)
  }

  const openAdd = (meal: string) => {
    setPendingMeal(meal)
    navigate('nutrition/add')
  }

  const nutrientRow: { key: NutrientKey; label: string; goalValue: number | null }[] = [
    { key: 'protein', label: t.nutrition.protein, goalValue: goal.protein },
    { key: 'carbs', label: t.nutrition.carbs, goalValue: goal.carbs },
    { key: 'fat', label: t.nutrition.fat, goalValue: goal.fat },
  ]

  return (
    <div className="mx-auto w-full max-w-md px-5 pb-6">
      <header className="flex items-start justify-between gap-3 pt-8">
        <div>
          <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">{t.nutrition.title}</h1>
          <p className="mt-1 text-sm text-muted">{t.nutrition.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => navigate('nutrition/scan')}
          aria-label={t.nutrition.scan}
          className="grid size-11 shrink-0 place-items-center rounded-2xl bg-accent text-accent-ink"
        >
          <CameraIcon className="size-5" />
        </button>
      </header>

      <div className="mt-4 flex items-center justify-between gap-2">
        <Segmented
          value={date === toDayKey(new Date()) ? 'today' : 'other'}
          label={t.nutrition.date}
          options={[
            { value: 'today', label: t.common.today },
            { value: 'other', label: t.nutrition.yesterday },
          ]}
          onChange={(value) =>
            changeDate(toDayKey(value === 'today' ? new Date() : addDays(new Date(), -1)))
          }
        />
        <button
          type="button"
          onClick={() => void copyYesterday()}
          className="shrink-0 rounded-full border border-line px-3 py-1.5 text-[11px] font-bold text-muted"
        >
          {t.nutrition.copyYesterday}
        </button>
      </div>

      <section className="card mt-3 p-5">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-[11px] font-bold uppercase tracking-wide text-muted">
            {t.dashboard.calories}
          </p>
          <p className="text-[11px] font-semibold text-muted">
            {goal.trackCalories ? `${formatNumber(goal.calories)} ${t.common.kcal}` : t.nutrition.noGoal}
          </p>
        </div>
        <p className="mt-1.5 text-[32px] font-extrabold leading-none tabular-nums">
          {formatNumber(kcal)}
          <span className="text-sm font-medium text-muted"> {t.common.kcal}</span>
        </p>
        <div className="mt-3">
          <ProgressBar ratio={ratio} danger={ratio > 1} />
        </div>
        <p className="mt-1.5 text-[10px] font-semibold text-muted">
          {goal.trackCalories
            ? ratio > 1
              ? `${t.nutrition.over}: ${formatNumber(kcal - goal.calories)} ${t.common.kcal}`
              : `${t.nutrition.remaining}: ${formatNumber(goal.calories - kcal)} ${t.common.kcal}`
            : t.nutrition.noGoal}
        </p>

        <div className="mt-4 grid grid-cols-3 gap-2">
          {nutrientRow.map((row) => {
            const value = totals.totals[row.key]
            const partial = totals.partial.includes(row.key)
            return (
              <div key={row.key} className="rounded-xl bg-elevated p-2 text-center">
                <p className="text-[9px] font-bold uppercase tracking-wide text-muted">{row.label}</p>
                <p className="mt-1 text-sm font-extrabold tabular-nums">
                  {value === null ? '—' : formatNumber(value)}
                  {partial ? '≥' : ''}
                  <span className="text-[9px] font-medium text-muted"> {t.common.g}</span>
                </p>
                <p className="text-[9px] text-muted">
                  {row.goalValue !== null ? `/ ${formatNumber(row.goalValue)}` : ''}
                </p>
              </div>
            )
          })}
        </div>
        {totals.partial.length > 0 ? (
          <p className="mt-2 text-[10px] leading-relaxed text-muted">⚠ {t.nutrition.partialValues}</p>
        ) : null}
      </section>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button onClick={() => openAdd(settings.mealCategories[0] ?? 'breakfast')}>
          <PlusIcon className="size-3.5" />
          {t.nutrition.addFood}
        </Button>
        <Button variant="ghost" onClick={() => setQuick(true)}>
          {t.nutrition.quickAdd}
        </Button>
      </div>

      {entries.length === 0 ? (
        <EmptyState icon={<BowlIcon className="size-5" />} title={t.nutrition.emptyDay} body={t.nutrition.emptyDayBody} />
      ) : null}

      <div className="mt-4 space-y-3">
        {settings.mealCategories.map((meal) => {
          const mealEntries = entries.filter((entry) => entry.meal === meal)
          const mealTotals = sumNutrients(mealEntries)
          return (
            <section key={meal} className="card overflow-hidden">
              <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
                <p className="text-xs font-extrabold">{mealLabel(meal, t)}</p>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-semibold text-muted tabular-nums">
                    {mealTotals.totals.kcal === null ? '—' : formatNumber(mealTotals.totals.kcal)}{' '}
                    {t.common.kcal}
                  </span>
                  <button
                    type="button"
                    aria-label={`${t.nutrition.addFood} ${mealLabel(meal, t)}`}
                    onClick={() => openAdd(meal)}
                    className="grid size-6 place-items-center rounded-full bg-accent-soft text-accent"
                  >
                    <PlusIcon className="size-3.5" />
                  </button>
                </div>
              </div>
              {mealEntries.length === 0 ? (
                <p className="px-4 py-3 text-[11px] text-muted">{t.nutrition.emptyMeal}</p>
              ) : (
                <ul className="divide-y divide-line">
                  {mealEntries.map((entry) => (
                    <li key={entry.id} className="flex items-center gap-2 px-4 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold">{entry.name}</p>
                        <p className="text-[10px] text-muted tabular-nums">
                          {formatNumber(entry.grams)} {t.common.g} ·{' '}
                          {entry.nutrients.kcal === null ? '—' : formatNumber(entry.nutrients.kcal)}{' '}
                          {t.common.kcal}
                          {entry.estimated ? ` · ${t.common.estimated}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={t.nutrition.deleteEntry}
                        onClick={() => void removeEntry(entry)}
                        className="grid size-7 place-items-center rounded-full text-muted transition hover:text-danger"
                      >
                        <TrashIcon className="size-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )
        })}
      </div>

      <div className="mt-4 flex gap-2">
        <Button variant="ghost" full onClick={() => navigate('nutrition/recipes')}>
          {t.nutrition.recipes}
        </Button>
        <Button variant="ghost" full onClick={() => navigate('nutrition/scan')}>
          <CameraIcon className="size-3.5" />
          {t.nutrition.scan}
        </Button>
      </div>

      <Sheet
        open={quick}
        title={t.nutrition.quickAdd}
        onClose={() => setQuick(false)}
        footer={
          <Button full onClick={() => void addQuick()}>
            {t.nutrition.addToDiary}
          </Button>
        }
      >
        <div className="space-y-3">
          <label className="block">
            <span className="text-[11px] font-bold uppercase tracking-wide text-muted">
              {t.nutrition.foodName}
            </span>
            <input
              value={quickName}
              onChange={(event) => setQuickName(event.target.value)}
              className="mt-1 w-full rounded-xl border border-line bg-bg/60 px-3 py-2.5 text-sm"
            />
          </label>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wide text-muted">
              {t.nutrition.selectMeal}
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {settings.mealCategories.map((meal) => (
                <button
                  key={meal}
                  type="button"
                  onClick={() => setQuickMeal(meal)}
                  className={`rounded-full border px-3 py-1 text-[11px] font-bold ${
                    quickMeal === meal
                      ? 'border-accent bg-accent text-accent-ink'
                      : 'border-line text-muted'
                  }`}
                >
                  {mealLabel(meal, t)}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <NumberField label={t.common.kcal} value={quickKcal} min={0} onChange={setQuickKcal} />
            <NumberField label={t.nutrition.protein} value={quickProtein} min={0} onChange={setQuickProtein} suffix="g" />
            <NumberField label={t.nutrition.carbs} value={quickCarbs} min={0} onChange={setQuickCarbs} suffix="g" />
            <NumberField label={t.nutrition.fat} value={quickFat} min={0} onChange={setQuickFat} suffix="g" />
          </div>
        </div>
      </Sheet>

      {toast ? <Toast message={toast} onDone={() => setToast(null)} /> : null}
    </div>
  )
}
