import { useRef, useState } from 'react'
import { useI18n } from '../../i18n/I18nProvider'
import { useSettings } from '../../state/SettingsProvider'
import { goBack, navigate } from '../../navigation'
import { Button, NumberField, ScreenHeader, Segmented, Sheet, TextField, Toast, Toggle } from '../../components/ui'
import { CameraIcon, ImageIcon, SparkIcon, TrashIcon } from '../../components/icons'
import {
  ScanError,
  prepareImage,
  scanFoodPhoto,
  scanNutritionLabel,
  type ScanDiagnostics,
  type ScannedFoodItem,
  type ScannedLabel,
  type ScanInput,
} from '../../lib/ai'
import { AiConnectionTester, ScanDiagnosticsBlock, scanErrorMessage } from '../../components/AiConnectionTester'
import { listDiary, saveDiaryEntry, saveFood, ensureFoodLibrary } from '../../db/nutrition'
import { isDuplicateEntry, per100FromTotal, quickEntry } from '../../lib/nutrition'
import { createId } from '../../lib/id'
import { toDayKey, roundTo } from '../../lib/format'
import { mealLabel } from '../NutritionScreen'
import type { AiProviderId, FoodRecord, Nutrients } from '../../db/types'

type Phase = 'idle' | 'ready' | 'analyzing' | 'done'

interface EditableItem extends ScannedFoodItem {
  id: string
}

export function ScannerScreen() {
  const { t, formatNumber } = useI18n()
  const { settings, updateSettings } = useSettings()
  const fileInput = useRef<HTMLInputElement>(null)
  const cameraInput = useRef<HTMLInputElement>(null)

  const [mode, setMode] = useState<'food' | 'label'>('food')
  const [phase, setPhase] = useState<Phase>('idle')
  const [image, setImage] = useState<ScanInput | null>(null)
  const [items, setItems] = useState<EditableItem[]>([])
  const [label, setLabel] = useState<ScannedLabel | null>(null)
  const [error, setError] = useState<{
    message: string
    detail?: string
    diagnostics?: ScanDiagnostics
  } | null>(null)
  const [warnings, setWarnings] = useState<string[]>([])
  const [description, setDescription] = useState('')
  const [mealSummary, setMealSummary] = useState('')
  const [skipDuplicates, setSkipDuplicates] = useState(true)
  const [meal, setMeal] = useState(settings.mealCategories[0] ?? 'breakfast')
  const [toast, setToast] = useState<string | null>(null)
  const [expert, setExpert] = useState(false)
  const [keyDraft, setKeyDraft] = useState(settings.ai.apiKey)
  const [modelDraft, setModelDraft] = useState(settings.ai.model)
  const [manual, setManual] = useState(false)
  const [manualName, setManualName] = useState('')
  const [manualKcal, setManualKcal] = useState<number | null>(null)
  const [manualProtein, setManualProtein] = useState<number | null>(null)
  const [manualCarbs, setManualCarbs] = useState<number | null>(null)
  const [manualFat, setManualFat] = useState<number | null>(null)

  const provider = settings.ai.provider
  const ready =
    provider !== 'manual' && settings.ai.consent && settings.ai.apiKey.trim().length > 0

  const failWith = (cause: unknown, fallback: string) => {
    if (cause instanceof ScanError) {
      setError({
        message: scanErrorMessage(cause.code, t.scanner),
        detail: cause.detail,
        diagnostics: cause.diagnostics,
      })
      return
    }
    setError({ message: fallback })
  }

  const onFile = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    setItems([])
    setLabel(null)
    setWarnings([])
    try {
      const prepared = await prepareImage(file)
      setImage(prepared)
      setPhase('ready')
    } catch (cause) {
      setPhase('idle')
      failWith(cause, t.scanner.errorImage)
    }
  }

  /** After a successful scan, keep the model that actually answered. */
  const rememberModel = (usedModel?: string) => {
    if (!usedModel || usedModel === settings.ai.model) return
    void updateSettings({ ai: { model: usedModel } })
    setModelDraft(usedModel)
  }

  const analyze = async () => {
    if (!image) return
    setPhase('analyzing')
    setError(null)
    try {
      if (mode === 'food') {
        const result = await scanFoodPhoto(image, settings.ai, settings.language, description)
        setItems(result.items.map((item) => ({ ...item, id: createId('scan') })))
        setWarnings(result.warnings)
        setMealSummary(result.mealSummary ?? '')
        rememberModel(result.model)
      } else {
        const result = await scanNutritionLabel(image, settings.ai)
        setLabel(result)
        rememberModel(result.model)
      }
      setPhase('done')
    } catch (cause) {
      setPhase('ready')
      failWith(cause, t.scanner.errorNetwork)
    }
  }

  const updateItem = (id: string, patch: Partial<EditableItem>) => {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)))
  }

  const addAll = async () => {
    const date = toDayKey(new Date())
    const existing = await listDiary(date)
    let added = 0
    let skipped = 0
    for (const item of items) {
      if (item.kcal === null && item.protein === null) continue
      if (!item.estimatedGrams || item.estimatedGrams <= 0) continue
      const entry = quickEntry(
        {
          kcal: item.kcal === null ? null : Math.round(item.kcal),
          protein: item.protein,
          carbs: item.carbs,
          fat: item.fat,
        },
        meal,
        date,
        item.name,
      )
      entry.grams = item.estimatedGrams
      entry.nameEn = item.nameEn
      entry.estimated = true
      entry.source = 'scan'
      entry.quantityNote = `${t.common.estimated} · ${item.confidence}`
      if (skipDuplicates && isDuplicateEntry(entry, [...existing, entry])) {
        skipped += 1
        continue
      }
      await saveDiaryEntry(entry)
      existing.push(entry)
      added += 1
    }
    if (skipped > 0) {
      setToast(t.features.scan.duplicatesSkipped.replace('{count}', String(skipped)))
    } else {
      setToast(`${t.scanner.addedCount}: ${formatNumber(added)}`)
    }
    window.setTimeout(() => navigate('nutrition'), 700)
  }

  const addManual = async () => {
    if (!manualName.trim() || manualKcal === null) return
    const date = toDayKey(new Date())
    const entry = quickEntry(
      { kcal: manualKcal, protein: manualProtein, carbs: manualCarbs, fat: manualFat },
      meal,
      date,
      manualName.trim(),
    )
    const existing = await listDiary(date)
    if (isDuplicateEntry(entry, existing)) {
      setToast(t.nutrition.duplicate)
      return
    }
    await saveDiaryEntry(entry)
    setManual(false)
    setToast(t.nutrition.added)
    window.setTimeout(() => navigate('nutrition'), 700)
  }

  const saveLabelFood = async () => {
    if (!label) return
    await ensureFoodLibrary()
    const basis = label.basis === 'perServing' && label.servingGrams ? label.servingGrams : 100
    const total: Nutrients = {
      kcal: label.kcal,
      protein: label.protein,
      carbs: label.carbs,
      fat: label.fat,
      fiber: label.fiber,
      sugar: label.sugar,
      sodium: label.sodium,
    }
    const per100 = basis === 100 ? total : per100FromTotal(total, basis)
    const now = new Date().toISOString()
    const food: FoodRecord = {
      id: createId('food'),
      name: label.name,
      nameEn: label.name,
      aliases: [],
      per100,
      servings:
        basis !== 100
          ? [
              { id: 'hundred', label: '100 גרם', labelEn: '100 g', grams: 100 },
              { id: 'serving', label: 'מנה', labelEn: 'serving', grams: roundTo(basis, 1) },
            ]
          : [{ id: 'hundred', label: '100 גרם', labelEn: '100 g', grams: 100 }],
      category: 'mixed',
      source: `Label photo (${settings.ai.provider})`,
      verified: false,
      barcode: label.barcode,
      kind: 'imported',
      favorite: false,
      createdAt: now,
      updatedAt: now,
    }
    await saveFood(food)
    setToast(t.scanner.labelSaved)
    window.setTimeout(() => navigate('nutrition'), 800)
  }

  return (
    <div className="mx-auto w-full max-w-md px-5 pb-8">
      <ScreenHeader
        title={t.scanner.title}
        subtitle={t.scanner.subtitle}
        back={() => goBack('nutrition')}
        action={
          <button
            type="button"
            onClick={() => setExpert(true)}
            aria-label={t.scanner.provider}
            className="grid size-10 shrink-0 place-items-center rounded-2xl border border-line bg-surface text-accent"
          >
            <SparkIcon className="size-5" />
          </button>
        }
      />

      <div className="mt-4">
        <Segmented
          value={mode}
          label={t.scanner.title}
          options={[
            { value: 'food', label: t.scanner.title },
            { value: 'label', label: t.scanner.labelMode },
          ]}
          onChange={(value) => {
            setMode(value)
            setPhase('idle')
            setImage(null)
            setItems([])
            setLabel(null)
            setError(null)
          }}
        />
      </div>

      {provider === 'manual' ? (
        <section className="card mt-3 border-dashed p-4">
          <p className="text-xs font-bold">{t.scanner.noKeyTitle}</p>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">{t.scanner.manualBody}</p>
          <div className="mt-3 flex gap-2">
            <Button variant="ghost" onClick={() => setManual(true)}>
              {t.scanner.manual}
            </Button>
            <Button onClick={() => setExpert(true)}>{t.scanner.provider}</Button>
          </div>
        </section>
      ) : null}

      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant="ghost" onClick={() => cameraInput.current?.click()}>
          <CameraIcon className="size-3.5" />
          {t.scanner.openCamera}
        </Button>
        <Button variant="ghost" onClick={() => fileInput.current?.click()}>
          <ImageIcon className="size-3.5" />
          {t.scanner.fromGallery}
        </Button>
      </div>
      <input
        ref={cameraInput}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(event) => void onFile(event.target.files?.[0])}
      />
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => void onFile(event.target.files?.[0])}
      />

      {image ? (
        <div className="card mt-3 overflow-hidden">
          <img src={image.dataUrl} alt="" className="max-h-64 w-full object-cover" />
          <div className="p-3">
            <p className="text-[10px] leading-relaxed text-muted">{t.scanner.privacyNote}</p>
            {provider === 'manual' ? (
              <p className="mt-2 text-[11px] font-semibold text-muted">{t.scanner.manualBody}</p>
            ) : !ready ? (
              <div className="mt-2 rounded-xl border border-danger/30 bg-danger/5 p-2.5">
                <p className="text-[11px] font-bold text-danger">
                  {!settings.ai.consent ? t.scanner.consentMissing : t.scanner.keyMissing}
                </p>
                <Button variant="ghost" onClick={() => setExpert(true)}>
                  {t.scanner.provider}
                </Button>
              </div>
            ) : (
              <Button full disabled={phase === 'analyzing'} onClick={() => void analyze()}>
                {phase === 'analyzing' ? t.scanner.analyzing : mode === 'food' ? t.scanner.analyze : t.scanner.readLabel}
              </Button>
            )}
            <p className="mt-2 text-[10px] leading-relaxed text-muted">{t.scanner.analyzeHint}</p>
          </div>
        </div>
      ) : null}

      {mode === 'food' ? (
        <div className="mt-3">
          <TextField
            label={t.features.scan.description}
            value={description}
            onChange={setDescription}
            placeholder={t.features.scan.descriptionHint}
          />
        </div>
      ) : null}

      {error ? (
        <div className="card mt-3 border-danger/40 p-3">
          <p className="text-[11px] font-bold text-danger">{error.message}</p>
          {error.detail ? (
            <p dir="ltr" className="mt-1 break-words rounded-lg bg-elevated p-2 text-[10px] leading-relaxed text-muted">
              {error.detail}
            </p>
          ) : null}
          {error.diagnostics ? (
            <ScanDiagnosticsBlock diagnostics={error.diagnostics} t={t.scanner} />
          ) : null}
          <div className="mt-2 flex gap-2">
            <Button variant="ghost" onClick={() => void analyze()}>
              {t.common.retry}
            </Button>
            <Button variant="ghost" onClick={() => setManual(true)}>
              {t.scanner.manual}
            </Button>
          </div>
        </div>
      ) : null}

      {mode === 'food' && phase === 'done' ? (
        <section className="mt-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">{t.scanner.results}</h2>
            <span className="chip">{t.common.estimated}</span>
          </div>
          <p className="mt-1.5 text-[10px] leading-relaxed text-muted">{t.scanner.estimatedNote}</p>
          {mealSummary ? (
            <p className="mt-1.5 text-[11px] font-semibold leading-relaxed text-ink">{mealSummary}</p>
          ) : null}
          <p className="mt-1 text-[10px] leading-relaxed text-muted">{t.features.scan.estimateNote}</p>
          <div className="mt-2">
            <Toggle
              label={t.features.scan.skipDuplicate}
              checked={skipDuplicates}
              onChange={setSkipDuplicates}
            />
          </div>
          {items.length === 0 ? (
            <div className="card mt-2 border-dashed p-4">
              <p className="text-xs font-bold">{t.scanner.noResults}</p>
              <p className="mt-1 text-[11px] text-muted">{t.scanner.noResultsBody}</p>
            </div>
          ) : (
            <div className="mt-2 space-y-2">
              {items.map((item) => (
                <div key={item.id} className="card p-3">
                  <div className="flex items-center justify-between gap-2">
                    <input
                      value={item.name}
                      onChange={(event) => updateItem(item.id, { name: event.target.value })}
                      className="min-w-0 flex-1 bg-transparent text-xs font-bold outline-none"
                    />
                    <button
                      type="button"
                      aria-label={t.common.delete}
                      onClick={() => setItems((current) => current.filter((entry) => entry.id !== item.id))}
                      className="text-muted transition hover:text-danger"
                    >
                      <TrashIcon className="size-3.5" />
                    </button>
                  </div>
                  <p className="mt-0.5 text-[10px] text-muted">
                    {t.scanner.confidence}:{' '}
                    {item.confidence === 'high'
                      ? t.scanner.high
                      : item.confidence === 'low'
                        ? t.scanner.low
                        : t.scanner.medium}
                    {item.notes ? ` · ${item.notes}` : ''}
                  </p>
                  {item.gramsLow || item.gramsHigh ? (
                    <p className="mt-0.5 text-[10px] font-semibold text-muted tabular-nums">
                      {t.features.scan.gramsRange}: {item.gramsLow ?? '—'}–{item.gramsHigh ?? '—'} g
                    </p>
                  ) : null}
                  {(item.hiddenIngredients?.length ?? 0) > 0 ? (
                    <div className="mt-1.5 rounded-lg border border-accent/25 bg-accent-soft px-2 py-1.5">
                      <p className="text-[9px] font-bold uppercase tracking-wide text-accent">
                        {t.features.scan.hidden}
                      </p>
                      <p className="mt-0.5 text-[10px] leading-snug text-ink">
                        {item.hiddenIngredients?.join(' · ')}
                      </p>
                    </div>
                  ) : null}
                  <div className="mt-2 grid grid-cols-5 gap-1.5">
                    <NumberField
                      label={t.common.g}
                      value={item.estimatedGrams}
                      min={1}
                      onChange={(value) => updateItem(item.id, { estimatedGrams: value })}
                    />
                    <NumberField
                      label={t.common.kcal}
                      value={item.kcal}
                      min={0}
                      onChange={(value) => updateItem(item.id, { kcal: value })}
                    />
                    <NumberField
                      label={t.nutrition.protein.slice(0, 3)}
                      value={item.protein}
                      min={0}
                      onChange={(value) => updateItem(item.id, { protein: value })}
                    />
                    <NumberField
                      label={t.nutrition.carbs.slice(0, 3)}
                      value={item.carbs}
                      min={0}
                      onChange={(value) => updateItem(item.id, { carbs: value })}
                    />
                    <NumberField
                      label={t.nutrition.fat.slice(0, 3)}
                      value={item.fat}
                      min={0}
                      onChange={(value) => updateItem(item.id, { fat: value })}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {warnings.length > 0 ? (
            <p className="mt-2 text-[10px] leading-relaxed text-muted">
              {warnings.includes('no-food-detected') ? t.scanner.warningsEmpty : t.scanner.warningsIncomplete}
            </p>
          ) : null}

          {items.length > 0 ? (
            <>
              <MealPicker meal={meal} onChange={setMeal} />
              <p className="mt-2 text-[10px] leading-relaxed text-muted">{t.scanner.confirmHint}</p>
              <Button full onClick={() => void addAll()}>
                {t.scanner.addAll}
              </Button>
            </>
          ) : null}
        </section>
      ) : null}

      {mode === 'label' && phase === 'done' && label ? (
        <section className="mt-4">
          <h2 className="text-sm font-bold">{t.scanner.labelResult}</h2>
          <div className="card mt-2 p-4">
            <p className="text-sm font-extrabold">{label.name}</p>
            <p className="mt-1 text-[10px] text-muted">
              {label.basis === 'perServing' ? t.nutrition.portion : t.nutrition.per100}
              {label.servingGrams ? ` · ${formatNumber(label.servingGrams)} g` : ''}
              {label.barcode ? ` · ${label.barcode}` : ''}
            </p>
            <div className="mt-3 grid grid-cols-4 gap-1.5">
              {[
                { label: t.common.kcal, value: label.kcal },
                { label: t.nutrition.protein, value: label.protein },
                { label: t.nutrition.carbs, value: label.carbs },
                { label: t.nutrition.fat, value: label.fat },
              ].map((item) => (
                <div key={item.label} className="rounded-lg bg-elevated p-2 text-center">
                  <p className="text-[9px] uppercase text-muted">{item.label}</p>
                  <p className="text-xs font-extrabold tabular-nums">
                    {item.value === null ? '—' : formatNumber(item.value)}
                  </p>
                </div>
              ))}
            </div>
            <Button full onClick={() => void saveLabelFood()}>
              {t.scanner.applyLabel}
            </Button>
          </div>
        </section>
      ) : null}

      <Sheet open={expert} title={t.scanner.provider} onClose={() => setExpert(false)}>
        <div className="space-y-4">
          <Segmented<AiProviderId>
            value={provider}
            label={t.scanner.provider}
            options={[
              { value: 'manual', label: t.scanner.providerManual },
              { value: 'gemini', label: t.scanner.providerGemini },
            ]}
            onChange={(value) => void updateSettings({ ai: { provider: value } })}
          />
          <p className="text-[11px] leading-relaxed text-muted">{t.scanner.manualBody}</p>
          <p className="text-[11px] leading-relaxed text-muted">{t.scanner.consentBody}</p>
          {provider !== 'manual' ? (
            <>
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  checked={settings.ai.consent}
                  onChange={(event) => void updateSettings({ ai: { consent: event.target.checked } })}
                  className="mt-0.5 size-4 accent-[var(--app-accent)]"
                />
                <span className="text-[11px] leading-relaxed">{t.scanner.consent}</span>
              </label>
              <TextField
                label={t.scanner.apiKey}
                value={keyDraft}
                onChange={setKeyDraft}
                type="password"
                dir="ltr"
                placeholder="AIza…"
              />
              <p className="text-[10px] leading-relaxed text-muted">{t.scanner.apiKeyHint}</p>
              <TextField label={t.scanner.model} value={modelDraft} onChange={setModelDraft} dir="ltr" />
              <AiConnectionTester
                apiKey={keyDraft}
                model={modelDraft}
                onUseModel={(model) => {
                  setModelDraft(model)
                  void updateSettings({ ai: { apiKey: keyDraft.trim(), model } })
                }}
              />
              <Button
                full
                onClick={() => {
                  void updateSettings({ ai: { apiKey: keyDraft.trim(), model: modelDraft.trim() } })
                  setToast(t.scanner.keySaved)
                }}
              >
                {t.scanner.saveKey}
              </Button>
            </>
          ) : null}
          <Button variant="ghost" full onClick={() => setManual(true)}>
            {t.scanner.manual}
          </Button>
        </div>
      </Sheet>

      <Sheet open={manual} title={t.scanner.manual} onClose={() => setManual(false)}>
        <div className="space-y-3">
          <TextField label={t.nutrition.foodName} value={manualName} onChange={setManualName} />
          <div className="grid grid-cols-2 gap-2">
            <NumberField label={t.common.kcal} value={manualKcal} min={0} onChange={setManualKcal} />
            <NumberField label={t.nutrition.protein} value={manualProtein} min={0} onChange={setManualProtein} suffix="g" />
            <NumberField label={t.nutrition.carbs} value={manualCarbs} min={0} onChange={setManualCarbs} suffix="g" />
            <NumberField label={t.nutrition.fat} value={manualFat} min={0} onChange={setManualFat} suffix="g" />
          </div>
          <MealPicker meal={meal} onChange={setMeal} />
          <Button full onClick={() => void addManual()}>
            {t.nutrition.addToDiary}
          </Button>
        </div>
      </Sheet>

      {toast ? <Toast message={toast} onDone={() => setToast(null)} /> : null}
    </div>
  )
}

function MealPicker({ meal, onChange }: { meal: string; onChange: (meal: string) => void }) {
  const { t } = useI18n()
  const { settings } = useSettings()
  return (
    <div className="mt-3">
      <p className="text-[11px] font-bold uppercase tracking-wide text-muted">{t.nutrition.selectMeal}</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {settings.mealCategories.map((entry) => (
          <button
            key={entry}
            type="button"
            onClick={() => onChange(entry)}
            className={`rounded-full border px-3 py-1 text-[11px] font-bold ${
              meal === entry ? 'border-accent bg-accent text-accent-ink' : 'border-line text-muted'
            }`}
          >
            {mealLabel(entry, t)}
          </button>
        ))}
      </div>
    </div>
  )
}
