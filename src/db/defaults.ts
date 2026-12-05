import { DEFAULT_GEMINI_MODEL, normalizeModelId } from '../lib/ai/gemini'
import type { AppSettings, Goals, Profile } from './types'

export const CALORIE_GOAL_MIN = 800
export const CALORIE_GOAL_MAX = 20000
export const PROTEIN_GOAL_MAX = 500
export const WATER_GOAL_MAX = 10000
export const STEPS_GOAL_MAX = 100000

export const DEFAULT_MEAL_CATEGORIES = ['breakfast', 'lunch', 'dinner', 'snacks']

export const DASHBOARD_CARDS = [
  'hero',
  'coach',
  'stats',
  'week',
  'plan',
  'quick',
  // v1.0 keys stay recognised so stored orders never crash; unused ones render nothing.
  'nutrition',
  'workout',
  'activity',
  'weight',
  'achievements',
] as const

export function createDefaultGoals(): Goals {
  return {
    // Requested starting goal.
    calories: 2000,
    protein: null,
    carbs: null,
    fat: null,
    fiber: null,
    waterMl: null,
    steps: 8000,
    targetWeightKg: null,
    type: 'maintain',
    trackCalories: true,
  }
}

export function createDefaultProfile(): Profile {
  return { name: '', heightCm: null, birthYear: null, sex: 'unspecified' }
}

export function createDefaultSettings(now = new Date()): AppSettings {
  const timestamp = now.toISOString()
  return {
    id: 'app',
    language: 'he',
    theme: 'dark',
    units: 'metric',
    goals: createDefaultGoals(),
    profile: createDefaultProfile(),
    rest: { autoStart: true, sound: true, vibration: true },
    ai: { provider: 'manual', consent: false, apiKey: '', model: DEFAULT_GEMINI_MODEL },
    barcodeEnabled: true,
    mealCategories: [...DEFAULT_MEAL_CATEGORIES],
    dashboard: { order: [...DASHBOARD_CARDS], hidden: [] },
    onboardingCompleted: false,
    installPromptDismissed: false,
    backupReminderDismissedAt: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  }
}

export function clampNumber(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) return fallback
  return Math.min(max, Math.max(min, Math.round(parsed)))
}

/** Clamps a positive measurement, or returns null when the value is not usable. */
export function optionalMeasure(
  value: unknown,
  min: number,
  max: number,
  digits = 1,
): number | null {
  if (value === null || value === undefined || value === '') return null
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) return null
  const factor = 10 ** digits
  return Math.round(parsed * factor) / factor
}

const MEAL_IDS = new Set(DEFAULT_MEAL_CATEGORIES)

/** Merges stored settings with current defaults so old records keep working. */
export function normalizeSettings(input: Partial<AppSettings> | undefined): AppSettings {
  const defaults = createDefaultSettings()
  if (!input) return defaults

  const calories = Number(input.goals?.calories)
  const safeCalories = Number.isFinite(calories)
    ? Math.min(CALORIE_GOAL_MAX, Math.max(CALORIE_GOAL_MIN, Math.round(calories)))
    : defaults.goals.calories

  const mealCategories = Array.isArray(input.mealCategories)
    ? input.mealCategories.filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
    : []

  const order = Array.isArray(input.dashboard?.order)
    ? input.dashboard.order.filter((key): key is string => typeof key === 'string')
    : []
  const known = order.filter((key) => (DASHBOARD_CARDS as readonly string[]).includes(key))
  const mergedOrder = [
    ...known.filter((key, index) => known.indexOf(key) === index),
    ...DASHBOARD_CARDS.filter((key) => !known.includes(key)),
  ]

  const aiProvider = input.ai?.provider === 'gemini' ? 'gemini' : 'manual'

  return {
    ...defaults,
    ...input,
    id: 'app',
    language: input.language === 'en' ? 'en' : 'he',
    theme: input.theme === 'light' ? 'light' : 'dark',
    units: input.units === 'imperial' ? 'imperial' : 'metric',
    goals: {
      ...createDefaultGoals(),
      ...input.goals,
      calories: safeCalories,
      protein: optionalMeasure(input.goals?.protein, 0, PROTEIN_GOAL_MAX, 0),
      carbs: optionalMeasure(input.goals?.carbs, 0, PROTEIN_GOAL_MAX, 0),
      fat: optionalMeasure(input.goals?.fat, 0, PROTEIN_GOAL_MAX, 0),
      fiber: optionalMeasure(input.goals?.fiber, 0, 200, 0),
      waterMl: optionalMeasure(input.goals?.waterMl, 0, WATER_GOAL_MAX, 0),
      steps: optionalMeasure(input.goals?.steps, 0, STEPS_GOAL_MAX, 0),
      targetWeightKg: optionalMeasure(input.goals?.targetWeightKg, 20, 400),
      type:
        input.goals?.type === 'lose' ||
        input.goals?.type === 'gain' ||
        input.goals?.type === 'recomp'
          ? input.goals.type
          : 'maintain',
      trackCalories: input.goals?.trackCalories !== false,
    },
    profile: {
      ...createDefaultProfile(),
      ...input.profile,
      name: typeof input.profile?.name === 'string' ? input.profile.name.slice(0, 60) : '',
      heightCm: optionalMeasure(input.profile?.heightCm, 50, 260, 0),
      birthYear: optionalMeasure(input.profile?.birthYear, 1900, 2020, 0),
      sex:
        input.profile?.sex === 'female' || input.profile?.sex === 'male'
          ? input.profile.sex
          : 'unspecified',
    },
    rest: {
      autoStart: input.rest?.autoStart !== false,
      sound: input.rest?.sound !== false,
      vibration: input.rest?.vibration !== false,
    },
    ai: {
      provider: aiProvider,
      consent: input.ai?.consent === true,
      apiKey: typeof input.ai?.apiKey === 'string' ? input.ai.apiKey.trim().slice(0, 200) : '',
      // Stored settings may still point at a model Google shut down, so every
      // load migrates retired ids to a live one instead of failing later.
      model: normalizeModelId(
        typeof input.ai?.model === 'string' && input.ai.model.trim()
          ? input.ai.model.trim().slice(0, 80)
          : defaults.ai.model,
      ),
    },
    barcodeEnabled: input.barcodeEnabled !== false,
    mealCategories: mealCategories.length > 0 ? mealCategories : [...DEFAULT_MEAL_CATEGORIES],
    dashboard: {
      order: mergedOrder,
      hidden: Array.isArray(input.dashboard?.hidden)
        ? input.dashboard.hidden.filter((key): key is string => typeof key === 'string')
        : [],
    },
    onboardingCompleted: input.onboardingCompleted === true,
    installPromptDismissed: input.installPromptDismissed === true,
    backupReminderDismissedAt:
      typeof input.backupReminderDismissedAt === 'string'
        ? input.backupReminderDismissedAt
        : null,
    createdAt: input.createdAt ?? defaults.createdAt,
    updatedAt: input.updatedAt ?? defaults.updatedAt,
  }
}

export function isBuiltinMeal(id: string): boolean {
  return MEAL_IDS.has(id)
}
