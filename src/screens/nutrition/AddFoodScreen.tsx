import { useMemo, useState } from 'react'
import { useI18n } from '../../i18n/I18nProvider'
import { useSettings } from '../../state/SettingsProvider'
import { goBack, navigate } from '../../navigation'
import { Button, EmptyState, NumberField, ScreenHeader, Sheet, Toast, TextField } from '../../components/ui'
import { SearchIcon, SparkIcon, TargetIcon } from '../../components/icons'
import { lookupBarcode, OFF_SOURCE, type BarcodeProduct } from '../../lib/openfoodfacts'
import { listFoods, saveFood, saveDiaryEntry, toggleFoodFavorite, listDiary } from '../../db/nutrition'
import { useAsyncData } from '../../hooks/useAsyncData'
import { entryFromFood, foodMatchesQuery, isDuplicateEntry, scaleNutrients } from '../../lib/nutrition'
import { createId } from '../../lib/id'
import { toDayKey } from '../../lib/format'
import { takePendingMeal } from '../../lib/pendingMeal'
import { mealLabel } from '../NutritionScreen'
import type { FoodRecord, Nutrients } from '../../db/types'
import type { FoodCategory } from '../../db/types'

const CATEGORIES: FoodCategory[] = [
  'protein',
  'carbs',
  'vegetables',
  'fruit',
  'dairy',
  'fats',
  'snacks',
  'drinks',
  'mixed',
]

export function AddFoodScreen() {
  const { t, language, formatNumber } = useI18n()
  const { settings } = useSettings()
  const { data: foods, reload } = useAsyncData<FoodRecord[]>(() => listFoods(), [])
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<FoodCategory | 'all'>('all')
  const [selected, setSelected] = useState<FoodRecord | null>(null)
  const [grams, setGrams] = useState<number | null>(100)
  const [meal, setMeal] = useState(() => takePendingMeal(settings.mealCategories[0] ?? 'breakfast'))
  const [toast, setToast] = useState<string | null>(null)
  const [custom, setCustom] = useState(false)
  const [customName, setCustomName] = useState('')
  const [customNameEn, setCustomNameEn] = useState('')
  const [customKcal, setCustomKcal] = useState<number | null>(null)
  const [customProtein, setCustomProtein] = useState<number | null>(null)
  const [customCarbs, setCustomCarbs] = useState<number | null>(null)
  const [customFat, setCustomFat] = useState<number | null>(null)
  const [barcodeOpen, setBarcodeOpen] = useState(false)
  const [barcodeValue, setBarcodeValue] = useState('')
  const [barcodeBusy, setBarcodeBusy] = useState(false)
  const [barcodeMessage, setBarcodeMessage] = useState<string | null>(null)
  const [barcodeProduct, setBarcodeProduct] = useState<BarcodeProduct | null>(null)

  const results = useMemo(() => {
    const byCategory = category === 'all' ? foods : foods.filter((food) => food.category === category)
    return byCategory
      .filter((food) => foodMatchesQuery(food, query))
      .sort((a, b) => Number(b.favorite) - Number(a.favorite) || a.name.localeCompare(b.name, 'he'))
  }, [foods, category, query])

  const preview = selected && grams ? scaleNutrients(selected.per100, grams, true) : null

  const add = async () => {
    if (!selected || !grams || grams <= 0) return
    const entry = entryFromFood(selected, grams, meal, toDayKey(new Date()))
    const existing = await listDiary(entry.date)
    if (isDuplicateEntry(entry, existing)) {
      setToast(t.nutrition.duplicate)
      return
    }
    await saveDiaryEntry(entry)
    setSelected(null)
    setGrams(100)
    setToast(t.nutrition.added)
    window.setTimeout(() => navigate('nutrition'), 600)
  }

  const createCustom = async () => {
    const name = customName.trim()
    if (!name || customKcal === null) return
    const now = new Date().toISOString()
    const per100: Nutrients = {
      kcal: customKcal,
      protein: customProtein,
      carbs: customCarbs,
      fat: customFat,
      fiber: null,
      sugar: null,
      sodium: null,
    }
    const food: FoodRecord = {
      id: createId('food'),
      name,
      nameEn: customNameEn.trim() || name,
      aliases: [],
      per100,
      servings: [{ id: 'hundred', label: '100 גרם', labelEn: '100 g', grams: 100 }],
      category: 'mixed',
      source: `${t.nutrition.customFood} — ${t.common.savedLocally}`,
      verified: false,
      barcode: null,
      kind: 'custom',
      favorite: false,
      createdAt: now,
      updatedAt: now,
    }
    await saveFood(food)
    setCustom(false)
    setCustomName('')
    setCustomNameEn('')
    setCustomKcal(null)
    setCustomProtein(null)
    setCustomCarbs(null)
    setCustomFat(null)
    reload()
    setToast(t.common.saved)
  }

  const runBarcode = async () => {
    setBarcodeBusy(true)
    setBarcodeMessage(null)
    setBarcodeProduct(null)
    const result = await lookupBarcode(barcodeValue)
    setBarcodeBusy(false)
    if (result.status === 'found') {
      setBarcodeProduct(result.product)
      setBarcodeMessage(t.features.barcode.found)
      return
    }
    setBarcodeMessage(
      result.status === 'invalid'
        ? t.features.barcode.invalid
        : result.status === 'not-found'
          ? t.features.barcode.notFound
          : t.features.barcode.error,
    )
  }

  const importProduct = async () => {
    if (!barcodeProduct) return
    const now = new Date().toISOString()
    const servings = [{ id: 'hundred', label: '100 גרם', labelEn: '100 g', grams: 100 }]
    if (barcodeProduct.servingGrams) {
      servings.push({
        id: 'serving',
        label: 'מנה',
        labelEn: 'serving',
        grams: Math.round(barcodeProduct.servingGrams),
      })
    }
    const food: FoodRecord = {
      id: createId('food'),
      name: barcodeProduct.name,
      nameEn: barcodeProduct.nameEn,
      aliases: barcodeProduct.brand ? [barcodeProduct.brand] : [],
      per100: barcodeProduct.per100,
      servings,
      category: 'mixed',
      source: OFF_SOURCE,
      verified: false,
      barcode: barcodeProduct.barcode,
      kind: 'imported',
      favorite: false,
      createdAt: now,
      updatedAt: now,
    }
    await saveFood(food)
    reload()
    setBarcodeOpen(false)
    setBarcodeProduct(null)
    setBarcodeValue('')
    setSelected(food)
    setGrams(food.servings[0]?.grams ?? 100)
  }

  return (
    <div className="mx-auto w-full max-w-md px-5 pb-6">
      <ScreenHeader
        title={t.nutrition.addFood}
        subtitle={t.nutrition.searchFood}
        back={() => goBack('nutrition')}
        action={
          <div className="mt-1 flex items-center gap-1.5">
            <button
              type="button"
              aria-label={t.features.barcode.title}
              onClick={() => setBarcodeOpen(true)}
              className="grid size-9 place-items-center rounded-xl border border-line bg-surface text-accent"
            >
              <TargetIcon className="size-4" />
            </button>
            <Button variant="ghost" onClick={() => setCustom(true)}>
              <SparkIcon className="size-3.5" />
              {t.nutrition.customFood}
            </Button>
          </div>
        }
      />

      <label className="mt-4 flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2.5">
        <SearchIcon className="size-4 text-muted" />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t.nutrition.searchFood}
          className="w-full bg-transparent text-sm outline-none"
        />
      </label>

      <div className="-mx-5 mt-2 overflow-x-auto px-5 no-scrollbar">
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setCategory('all')}
            className={`shrink-0 rounded-full border px-3 py-1 text-[11px] font-bold ${
              category === 'all' ? 'border-accent bg-accent text-accent-ink' : 'border-line text-muted'
            }`}
          >
            {t.nutrition.allCategories}
          </button>
          {CATEGORIES.map((entry) => (
            <button
              key={entry}
              type="button"
              onClick={() => setCategory(entry)}
              className={`shrink-0 rounded-full border px-3 py-1 text-[11px] font-bold ${
                category === entry ? 'border-accent bg-accent text-accent-ink' : 'border-line text-muted'
              }`}
            >
              {entry}
            </button>
          ))}
        </div>
      </div>

      {results.length === 0 ? (
        <EmptyState title={t.nutrition.noFoods} body={t.nutrition.emptyDayBody} />
      ) : (
        <div className="mt-3 space-y-1.5">
          {results.map((food) => (
            <div key={food.id} className="card flex items-center gap-2 p-3">
              <button
                type="button"
                onClick={() => {
                  setSelected(food)
                  setGrams(food.servings[0]?.grams ?? 100)
                }}
                className="min-w-0 flex-1 text-start"
              >
                <p className="truncate text-xs font-bold">
                  {language === 'he' ? food.name : food.nameEn}
                </p>
                <p className="text-[10px] text-muted tabular-nums">
                  {food.per100.kcal === null ? '—' : formatNumber(food.per100.kcal)} {t.common.kcal} ·{' '}
                  {t.nutrition.per100}
                  {food.verified ? '' : ` · ${t.nutrition.unverified}`}
                </p>
              </button>
              <button
                type="button"
                aria-label={t.nutrition.favorites}
                aria-pressed={food.favorite}
                onClick={() => void toggleFoodFavorite(food).then(reload)}
                className={`shrink-0 text-base leading-none ${food.favorite ? 'text-accent' : 'text-muted/50'}`}
              >
                ★
              </button>
            </div>
          ))}
        </div>
      )}

      <Sheet
        open={selected !== null}
        title={selected ? (language === 'he' ? selected.name : selected.nameEn) : ''}
        onClose={() => setSelected(null)}
        footer={
          <Button full onClick={() => void add()}>
            {t.nutrition.addToDiary}
          </Button>
        }
      >
        {selected ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {selected.servings.map((serving) => (
                <button
                  key={serving.id}
                  type="button"
                  onClick={() => setGrams(serving.grams)}
                  className="rounded-full border border-line px-3 py-1 text-[11px] font-bold text-muted"
                >
                  {language === 'he' ? serving.label : serving.labelEn} ({formatNumber(serving.grams)}g)
                </button>
              ))}
            </div>
            <NumberField
              label={t.nutrition.grams}
              value={grams}
              min={1}
              max={5000}
              suffix="g"
              onChange={setGrams}
            />
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-muted">
                {t.nutrition.selectMeal}
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {settings.mealCategories.map((entry) => (
                  <button
                    key={entry}
                    type="button"
                    onClick={() => setMeal(entry)}
                    className={`rounded-full border px-3 py-1 text-[11px] font-bold ${
                      meal === entry ? 'border-accent bg-accent text-accent-ink' : 'border-line text-muted'
                    }`}
                  >
                    {mealLabel(entry, t)}
                  </button>
                ))}
              </div>
            </div>
            {preview ? (
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { label: t.common.kcal, value: preview.kcal },
                  { label: t.nutrition.protein, value: preview.protein },
                  { label: t.nutrition.carbs, value: preview.carbs },
                  { label: t.nutrition.fat, value: preview.fat },
                ].map((item) => (
                  <div key={item.label} className="rounded-lg bg-elevated p-2 text-center">
                    <p className="text-[9px] uppercase text-muted">{item.label}</p>
                    <p className="text-xs font-extrabold tabular-nums">
                      {item.value === null ? '—' : formatNumber(item.value)}
                    </p>
                  </div>
                ))}
              </div>
            ) : null}
            <p className="text-[10px] leading-relaxed text-muted">{selected.source}</p>
          </div>
        ) : null}
      </Sheet>

      <Sheet
        open={custom}
        title={t.nutrition.customFood}
        onClose={() => setCustom(false)}
        footer={
          <Button full onClick={() => void createCustom()}>
            {t.common.save}
          </Button>
        }
      >
        <div className="space-y-3">
          <TextField label={t.nutrition.foodName} value={customName} onChange={setCustomName} />
          <TextField label={t.nutrition.foodNameEn} value={customNameEn} onChange={setCustomNameEn} dir="ltr" />
          <p className="text-[10px] leading-relaxed text-muted">{t.nutrition.per100}</p>
          <div className="grid grid-cols-2 gap-2">
            <NumberField label={t.common.kcal} value={customKcal} min={0} max={1000} onChange={setCustomKcal} />
            <NumberField label={t.nutrition.protein} value={customProtein} min={0} max={100} onChange={setCustomProtein} suffix="g" />
            <NumberField label={t.nutrition.carbs} value={customCarbs} min={0} max={100} onChange={setCustomCarbs} suffix="g" />
            <NumberField label={t.nutrition.fat} value={customFat} min={0} max={100} onChange={setCustomFat} suffix="g" />
          </div>
        </div>
      </Sheet>

      <Sheet
        open={barcodeOpen}
        title={t.features.barcode.title}
        onClose={() => setBarcodeOpen(false)}
        footer={
          barcodeProduct ? (
            <Button full onClick={() => void importProduct()}>
              {t.nutrition.addToDiary}
            </Button>
          ) : undefined
        }
      >
        <div className="space-y-3">
          <p className="text-[11px] leading-relaxed text-muted">{t.features.barcode.hint}</p>
          <TextField
            label={t.features.barcode.title}
            value={barcodeValue}
            onChange={(value) => setBarcodeValue(value.replace(/[^0-9]/g, '').slice(0, 14))}
            dir="ltr"
            type="tel"
            placeholder="7290000000000"
          />
          <Button full disabled={barcodeBusy} onClick={() => void runBarcode()}>
            {barcodeBusy ? t.features.barcode.looking : t.features.barcode.lookup}
          </Button>
          {barcodeMessage ? (
            <p className="text-[11px] font-semibold text-muted">{barcodeMessage}</p>
          ) : null}
          {barcodeProduct ? (
            <div className="card p-3">
              <p className="text-xs font-bold">{barcodeProduct.name}</p>
              {barcodeProduct.brand ? (
                <p className="text-[10px] text-muted">{barcodeProduct.brand}</p>
              ) : null}
              <div className="mt-2 grid grid-cols-4 gap-1.5">
                {[
                  { label: t.common.kcal, value: barcodeProduct.per100.kcal },
                  { label: t.nutrition.protein, value: barcodeProduct.per100.protein },
                  { label: t.nutrition.carbs, value: barcodeProduct.per100.carbs },
                  { label: t.nutrition.fat, value: barcodeProduct.per100.fat },
                ].map((entry) => (
                  <div key={entry.label} className="rounded-lg bg-elevated p-2 text-center">
                    <p className="text-[9px] uppercase text-muted">{entry.label}</p>
                    <p className="text-xs font-extrabold tabular-nums">
                      {entry.value === null ? '—' : formatNumber(entry.value)}
                    </p>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-[10px] leading-relaxed text-muted">
                {t.nutrition.per100} · {t.features.barcode.attribution}
              </p>
            </div>
          ) : null}
        </div>
      </Sheet>

      {toast ? <Toast message={toast} onDone={() => setToast(null)} /> : null}
    </div>
  )
}
