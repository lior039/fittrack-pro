import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useI18n } from '../i18n/I18nProvider'
import { useSettings } from '../state/SettingsProvider'
import { useInstallPrompt } from '../hooks/useInstallPrompt'
import { CALORIE_GOAL_MAX, CALORIE_GOAL_MIN } from '../db/defaults'
import type { AiProviderId, GoalType, Language, ThemeMode, UnitSystem } from '../db/types'
import { DownloadIcon, ShareIcon, ShieldIcon, UploadIcon } from '../components/icons'
import { Button, ConfirmDialog, NumberField, Segmented, Toast, TextField, Toggle } from '../components/ui'
import { backupToJson, parseBackup, restoreBackup, BackupError } from '../db/backup'
import { clearStore } from '../db'
import { STORE_NAMES } from '../db/types'
import { listWorkouts } from '../db/workouts'
import { listAllDiary } from '../db/nutrition'
import { listSteps, listWeights } from '../db/body'
import { buildCsv, csvFileName } from '../lib/csv'
import { AiConnectionTester } from '../components/AiConnectionTester'

const APP_VERSION = '1.1.1'

const CUSTOM_SECTIONS = ['hero', 'coach', 'stats', 'week', 'plan', 'quick'] as const

function Section({ title, children, hint }: { title: string; children: ReactNode; hint?: string }) {
  return (
    <section className="mt-5">
      <h2 className="px-1 text-[11px] font-bold uppercase tracking-wide text-muted">{title}</h2>
      <div className="card mt-2 divide-y divide-line overflow-hidden">{children}</div>
      {hint ? <p className="mt-1.5 px-1 text-[10px] leading-relaxed text-muted">{hint}</p> : null}
    </section>
  )
}

function Row({ children }: { children: ReactNode }) {
  return <div className="p-4">{children}</div>
}

export function SettingsScreen() {
  const { t } = useI18n()
  const { settings, updateSettings, reload } = useSettings()
  const { canInstall, isStandalone, isIOS, install } = useInstallPrompt()

  const [toast, setToast] = useState<string | null>(null)
  const [usage, setUsage] = useState<string | null>(null)
  const importInput = useRef<HTMLInputElement>(null)
  const [pendingImport, setPendingImport] = useState<string | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)

  const [calories, setCalories] = useState<number | null>(settings.goals.calories)
  const [protein, setProtein] = useState<number | null>(settings.goals.protein)
  const [carbs, setCarbs] = useState<number | null>(settings.goals.carbs)
  const [fat, setFat] = useState<number | null>(settings.goals.fat)
  const [water, setWater] = useState<number | null>(settings.goals.waterMl)
  const [stepsGoal, setStepsGoal] = useState<number | null>(settings.goals.steps)
  const [targetWeight, setTargetWeight] = useState<number | null>(settings.goals.targetWeightKg)
  const [goalType, setGoalType] = useState<GoalType>(settings.goals.type)
  const [name, setName] = useState(settings.profile.name)
  const [height, setHeight] = useState<number | null>(settings.profile.heightCm)
  const [birthYear, setBirthYear] = useState<number | null>(settings.profile.birthYear)
  const [keyDraft, setKeyDraft] = useState(settings.ai.apiKey)
  const [modelDraft, setModelDraft] = useState(settings.ai.model)

  useEffect(() => {
    setCalories(settings.goals.calories)
    setProtein(settings.goals.protein)
    setCarbs(settings.goals.carbs)
    setFat(settings.goals.fat)
    setWater(settings.goals.waterMl)
    setStepsGoal(settings.goals.steps)
    setTargetWeight(settings.goals.targetWeightKg)
    setGoalType(settings.goals.type)
    setName(settings.profile.name)
    setHeight(settings.profile.heightCm)
    setBirthYear(settings.profile.birthYear)
    setKeyDraft(settings.ai.apiKey)
    setModelDraft(settings.ai.model)
  }, [settings])

  useEffect(() => {
    let cancelled = false
    const storage = navigator.storage
    if (!storage?.estimate) {
      setUsage(t.common.unavailable)
      return
    }
    storage
      .estimate()
      .then((estimate) => {
        if (cancelled) return
        setUsage(
          estimate.usage == null ? t.common.unavailable : `${(estimate.usage / (1024 * 1024)).toFixed(2)} MB`,
        )
      })
      .catch(() => {
        if (!cancelled) setUsage(t.common.unavailable)
      })
    return () => {
      cancelled = true
    }
  }, [settings.updatedAt, t.common.unavailable])

  const saveGoals = async () => {
    await updateSettings({
      goals: {
        calories: Math.min(CALORIE_GOAL_MAX, Math.max(CALORIE_GOAL_MIN, Math.round(calories ?? settings.goals.calories))),
        protein,
        carbs,
        fat,
        waterMl: water,
        steps: stepsGoal,
        targetWeightKg: targetWeight,
        type: goalType,
      },
    })
    setToast(t.common.saved)
  }

  const saveProfile = async () => {
    await updateSettings({ profile: { name: name.trim().slice(0, 60), heightCm: height, birthYear } })
    setToast(t.common.saved)
  }

  const exportCsv = async () => {
    const [workouts, diary, weights, steps] = await Promise.all([
      listWorkouts(),
      listAllDiary(),
      listWeights(),
      listSteps(),
    ])
    if (workouts.length + diary.length + weights.length + steps.length === 0) {
      setToast(t.features.export.empty)
      return
    }
    const blob = new Blob(['\uFEFF' + buildCsv({ workouts, diary, weights, steps })], {
      type: 'text/csv;charset=utf-8',
    })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = csvFileName()
    anchor.click()
    URL.revokeObjectURL(url)
    setToast(t.features.export.exported)
  }

  const dashboardOrder = [
    ...settings.dashboard.order.filter((key) => (CUSTOM_SECTIONS as readonly string[]).includes(key)),
    ...CUSTOM_SECTIONS.filter((key) => !settings.dashboard.order.includes(key)),
  ]
  const sectionLabel: Record<string, string> = {
    hero: t.dashboard.calories,
    coach: t.features.dashboard.sectionCoach,
    stats: t.features.dashboard.sectionStats,
    week: t.features.dashboard.sectionWeek,
    plan: t.features.dashboard.sectionPlan,
    quick: t.features.dashboard.sectionQuick,
  }
  const saveDashboard = (order: string[]) => {
    void updateSettings({ dashboard: { order: [...order, ...CUSTOM_SECTIONS] } })
  }
  const toggleSection = (key: string) => {
    const hidden = settings.dashboard.hidden.includes(key)
      ? settings.dashboard.hidden.filter((entry) => entry !== key)
      : [...settings.dashboard.hidden, key]
    void updateSettings({ dashboard: { hidden } })
    setToast(t.features.dashboard.saved)
  }
  const moveSection = (key: string, direction: -1 | 1) => {
    const index = dashboardOrder.indexOf(key)
    const target = index + direction
    if (index === -1 || target < 0 || target >= dashboardOrder.length) return
    const next = [...dashboardOrder]
    const current = next[index] as string
    const swap = next[target] as string
    next[index] = swap
    next[target] = current
    saveDashboard(next)
  }

  const exportBackup = async () => {
    const json = await backupToJson()
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `fittrack-backup-${new Date().toISOString().slice(0, 10)}.json`
    anchor.click()
    URL.revokeObjectURL(url)
    setToast(t.settings.backupExportDone)
  }

  const onImportFile = async (file: File | undefined) => {
    if (!file) return
    const text = await file.text()
    try {
      // Validate before asking for confirmation.
      parseBackup(text)
      setPendingImport(text)
    } catch (cause) {
      setToast(cause instanceof BackupError ? t.settings.backupInvalid : t.settings.backupInvalid)
    }
  }

  const doImport = async () => {
    const text = pendingImport
    setPendingImport(null)
    if (!text) return
    try {
      await restoreBackup(text)
      await reload()
      setToast(t.settings.backupImportDone)
    } catch {
      setToast(t.settings.backupInvalid)
    }
  }

  const resetAll = async () => {
    setConfirmReset(false)
    for (const store of STORE_NAMES) {
      if (store === 'settings') continue
      await clearStore(store)
    }
    await reload()
    setToast(t.settings.resetDone)
  }

  return (
    <div className="mx-auto w-full max-w-md px-5 pb-6">
      <header className="pt-8">
        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">{t.settings.title}</h1>
        <p className="mt-1 text-sm text-muted">{t.settings.subtitle}</p>
      </header>

      <Section title={t.settings.language}>
        <Row>
          <Segmented<Language>
            value={settings.language}
            label={t.settings.language}
            options={[
              { value: 'he', label: t.settings.hebrew },
              { value: 'en', label: t.settings.english },
            ]}
            onChange={(language) => void updateSettings({ language })}
          />
        </Row>
      </Section>

      <Section title={t.settings.appearance}>
        <Row>
          <Segmented<ThemeMode>
            value={settings.theme}
            label={t.settings.appearance}
            options={[
              { value: 'dark', label: t.settings.dark },
              { value: 'light', label: t.settings.light },
            ]}
            onChange={(theme) => void updateSettings({ theme })}
          />
        </Row>
        <Row>
          <Segmented<UnitSystem>
            value={settings.units}
            label={t.settings.units}
            options={[
              { value: 'metric', label: t.settings.metric },
              { value: 'imperial', label: t.settings.imperial },
            ]}
            onChange={(units) => void updateSettings({ units })}
          />
        </Row>
      </Section>

      <Section title={t.settings.goals}>
        <Row>
          <div className="grid grid-cols-2 gap-2">
            <NumberField label={t.settings.calorieGoal} value={calories} min={CALORIE_GOAL_MIN} max={CALORIE_GOAL_MAX} step={50} onChange={setCalories} suffix={t.common.kcal} />
            <NumberField label={t.settings.proteinGoal} value={protein} min={0} max={500} onChange={setProtein} suffix="g" />
            <NumberField label={t.settings.carbsGoal} value={carbs} min={0} max={500} onChange={setCarbs} suffix="g" />
            <NumberField label={t.settings.fatGoal} value={fat} min={0} max={300} onChange={setFat} suffix="g" />
            <NumberField label={t.settings.waterGoal} value={water} min={0} max={10000} step={250} onChange={setWater} suffix="ml" />
            <NumberField label={t.settings.stepsGoal} value={stepsGoal} min={0} max={100000} step={500} onChange={setStepsGoal} />
            <NumberField label={`${t.settings.targetWeight} (${settings.units === 'imperial' ? 'lb' : 'kg'})`} value={targetWeight} min={0} max={400} step={0.5} onChange={setTargetWeight} />
          </div>
          <div className="mt-3">
            <Segmented<GoalType>
              value={goalType}
              label={t.settings.goalType}
              size="sm"
              options={[
                { value: 'maintain', label: t.settings.maintain },
                { value: 'lose', label: t.settings.lose },
                { value: 'gain', label: t.settings.gain },
                { value: 'recomp', label: t.settings.recomp },
              ]}
              onChange={setGoalType}
            />
          </div>
          <div className="mt-3 flex items-center justify-between">
            <Toggle
              label={t.settings.trackCalories}
              checked={settings.goals.trackCalories}
              onChange={(trackCalories) => void updateSettings({ goals: { trackCalories } })}
            />
          </div>
          <Button full onClick={() => void saveGoals()}>
            {t.common.save}
          </Button>
          <p className="mt-2 text-[10px] leading-relaxed text-muted">{t.settings.calorieGoalHint}</p>
        </Row>
      </Section>

      <Section title={t.settings.profile}>
        <Row>
          <div className="space-y-2">
            <TextField label={t.settings.profileName} value={name} onChange={setName} />
            <div className="grid grid-cols-2 gap-2">
              <NumberField label={`${t.settings.height} (cm)`} value={height} min={50} max={260} onChange={setHeight} />
              <NumberField label={t.settings.birthYear} value={birthYear} min={1900} max={2020} onChange={setBirthYear} />
            </div>
            <Segmented
              value={settings.profile.sex}
              label={t.settings.sex}
              options={[
                { value: 'female', label: t.settings.female },
                { value: 'male', label: t.settings.male },
                { value: 'unspecified', label: t.settings.unspecified },
              ]}
              onChange={(sex) => void updateSettings({ profile: { sex } })}
            />
            <Button full onClick={() => void saveProfile()}>
              {t.common.save}
            </Button>
          </div>
        </Row>
      </Section>

      <Section title={t.settings.restSettings}>
        <Row>
          <Toggle
            label={t.settings.autoStart}
            checked={settings.rest.autoStart}
            onChange={(autoStart) => void updateSettings({ rest: { autoStart } })}
          />
        </Row>
        <Row>
          <Toggle
            label={t.settings.restSound}
            checked={settings.rest.sound}
            onChange={(sound) => void updateSettings({ rest: { sound } })}
          />
        </Row>
        <Row>
          <Toggle
            label={t.settings.restVibration}
            checked={settings.rest.vibration}
            onChange={(vibration) => void updateSettings({ rest: { vibration } })}
          />
        </Row>
      </Section>

      <Section title={t.settings.aiSettings} hint={t.settings.aiPrivacy}>
        <Row>
          <Segmented<AiProviderId>
            value={settings.ai.provider}
            label={t.settings.aiProvider}
            options={[
              { value: 'manual', label: t.settings.aiManual },
              { value: 'gemini', label: t.settings.aiGemini },
            ]}
            onChange={(provider) => void updateSettings({ ai: { provider } })}
          />
        </Row>
        {settings.ai.provider !== 'manual' ? (
          <>
            <Row>
              <Toggle
                label={t.settings.aiConsent}
                checked={settings.ai.consent}
                onChange={(consent) => void updateSettings({ ai: { consent } })}
                hint={t.scanner.consentBody}
              />
            </Row>
            <Row>
              <div className="space-y-2">
                <TextField label={t.settings.aiKey} value={keyDraft} onChange={setKeyDraft} type="password" dir="ltr" />
                <TextField label={t.settings.aiModel} value={modelDraft} onChange={setModelDraft} dir="ltr" />
                <Button
                  full
                  onClick={() => {
                    void updateSettings({ ai: { apiKey: keyDraft.trim(), model: modelDraft.trim() } })
                    setToast(t.scanner.keySaved)
                  }}
                >
                  {t.scanner.saveKey}
                </Button>
                <AiConnectionTester
                  apiKey={keyDraft}
                  model={modelDraft}
                  onUseModel={(model) => {
                    setModelDraft(model)
                    void updateSettings({ ai: { apiKey: keyDraft.trim(), model } })
                  }}
                />
              </div>
            </Row>
          </>
        ) : null}
        <Row>
          <Toggle
            label={t.settings.barcode}
            checked={settings.barcodeEnabled}
            onChange={(barcodeEnabled) => void updateSettings({ barcodeEnabled })}
            hint={t.nutrition.barcodeHint}
          />
        </Row>
      </Section>

      <Section title={t.settings.install}>
        <Row>
          <div className="flex items-start gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">
              {isIOS ? <ShareIcon className="size-4" /> : <DownloadIcon className="size-4" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold">{isStandalone ? t.settings.installed : t.settings.install}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">
                {isStandalone
                  ? t.settings.installedBody
                  : canInstall
                    ? t.install.androidBody
                    : isIOS
                      ? t.settings.iosInstall
                      : t.settings.noInstall}
              </p>
              {canInstall && !isStandalone ? (
                <Button onClick={() => void install()}>{t.settings.installCta}</Button>
              ) : null}
            </div>
          </div>
        </Row>
      </Section>

      <Section title={t.settings.storage}>
        <Row>
          <div className="flex items-start gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-elevated text-accent">
              <ShieldIcon className="size-4" />
            </span>
            <div>
              <p className="text-sm font-bold">
                {t.settings.storageUsage}: {usage ?? '…'}
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">{t.settings.storageBody}</p>
            </div>
          </div>
        </Row>
      </Section>

      <Section title={t.settings.backup} hint={t.settings.backupHint}>
        <Row>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={() => void exportBackup()}>
              <DownloadIcon className="size-3.5" />
              {t.settings.export}
            </Button>
            <Button variant="ghost" onClick={() => importInput.current?.click()}>
              <UploadIcon className="size-3.5" />
              {t.settings.import}
            </Button>
            <input
              ref={importInput}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(event) => void onImportFile(event.target.files?.[0])}
            />
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-muted">{t.settings.dataNote}</p>
        </Row>
      </Section>

      <Section title={t.features.export.csv} hint={t.features.export.csvHint}>
        <Row>
          <Button variant="ghost" onClick={() => void exportCsv()}>
            <DownloadIcon className="size-3.5" />
            {t.features.export.csv}
          </Button>
        </Row>
      </Section>

      <Section title={t.features.dashboard.customize} hint={t.features.dashboard.customizeHint}>
        <Row>
          <div className="space-y-2">
            {dashboardOrder.map((key, index) => {
              const hiddenSection = settings.dashboard.hidden.includes(key)
              return (
                <div key={key} className="flex items-center gap-2">
                  <span className={`min-w-0 flex-1 truncate text-xs font-bold ${hiddenSection ? 'text-muted line-through' : ''}`}>
                    {sectionLabel[key] ?? key}
                  </span>
                  <button
                    type="button"
                    aria-label={`${t.features.dashboard.moveUp} ${sectionLabel[key] ?? key}`}
                    disabled={index === 0}
                    onClick={() => moveSection(key, -1)}
                    className="grid size-7 place-items-center rounded-full border border-line text-[11px] font-bold disabled:opacity-30"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label={`${t.features.dashboard.moveDown} ${sectionLabel[key] ?? key}`}
                    disabled={index === dashboardOrder.length - 1}
                    onClick={() => moveSection(key, 1)}
                    className="grid size-7 place-items-center rounded-full border border-line text-[11px] font-bold disabled:opacity-30"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    aria-pressed={!hiddenSection}
                    onClick={() => toggleSection(key)}
                    className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                      hiddenSection
                        ? 'border border-line text-muted'
                        : 'bg-accent-soft text-accent'
                    }`}
                  >
                    {hiddenSection ? t.features.dashboard.show : t.features.dashboard.hide}
                  </button>
                </div>
              )
            })}
            <button
              type="button"
              onClick={() => {
                saveDashboard([...CUSTOM_SECTIONS])
                void updateSettings({ dashboard: { hidden: [] } })
                setToast(t.features.dashboard.saved)
              }}
              className="text-[11px] font-bold text-accent"
            >
              {t.features.dashboard.reset}
            </button>
          </div>
        </Row>
      </Section>

      <Section title={t.settings.danger}>
        <Row>
          <Button variant="danger" full onClick={() => setConfirmReset(true)}>
            {t.settings.resetData}
          </Button>
        </Row>
      </Section>

      <Section title={t.settings.about}>
        <Row>
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-bold">{t.app.name}</p>
            <span className="text-xs font-semibold text-muted">
              {t.settings.version} {APP_VERSION}
            </span>
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted">{t.settings.aboutBody}</p>
        </Row>
      </Section>

      <ConfirmDialog
        open={pendingImport !== null}
        title={t.settings.import}
        body={t.settings.backupImportConfirm}
        confirmLabel={t.settings.import}
        onConfirm={() => void doImport()}
        onCancel={() => setPendingImport(null)}
      />
      <ConfirmDialog
        open={confirmReset}
        title={t.settings.resetData}
        body={t.settings.resetConfirm}
        confirmLabel={t.settings.resetData}
        danger
        onConfirm={() => void resetAll()}
        onCancel={() => setConfirmReset(false)}
      />

      {toast ? (
        <Toast
          message={toast}
          onDone={() => {
            setToast(null)
          }}
        />
      ) : null}
    </div>
  )
}
