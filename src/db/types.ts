/**
 * Domain types. Records always carry an `id`; day-based records carry a local
 * `YYYY-MM-DD` date key. Timestamps are ISO strings.
 */

export const STORE_NAMES = [
  'settings',
  'workouts',
  'exercises',
  'boxingSessions',
  'foods',
  'meals',
  'diary',
  'weights',
  'steps',
  'activity',
  'active',
  'routines',
  'recipes',
  'measurements',
  'recovery',
  'planner',
  'photos',
  // v3: Fight Academy (additive).
  'fightSessions',
  'fightState',
] as const

export type StoreName = (typeof STORE_NAMES)[number]

export type Language = 'he' | 'en'
export type ThemeMode = 'dark' | 'light'
export type UnitSystem = 'metric' | 'imperial'
export type GoalType = 'maintain' | 'lose' | 'gain' | 'recomp'

export interface Goals {
  /** Daily calorie goal. Defaults to 2000 kcal. `null` disables calorie tracking. */
  calories: number
  /** Optional macro goals, grams per day. `null` means "not set". */
  protein: number | null
  carbs: number | null
  fat: number | null
  fiber: number | null
  waterMl: number | null
  steps: number | null
  targetWeightKg: number | null
  type: GoalType
  /** When false the app hides calorie totals but still logs food. */
  trackCalories: boolean
}

export interface Profile {
  name: string
  heightCm: number | null
  birthYear: number | null
  sex: 'female' | 'male' | 'unspecified'
}

export interface RestSettings {
  autoStart: boolean
  sound: boolean
  vibration: boolean
}

export type AiProviderId = 'manual' | 'gemini'

export interface AiSettings {
  provider: AiProviderId
  /** Explicit consent to send a photo to the selected cloud provider. */
  consent: boolean
  /** User-owned key. Never shipped with the app and never sent anywhere but the provider. */
  apiKey: string
  model: string
}

export interface DashboardSettings {
  order: string[]
  hidden: string[]
}

export interface AppSettings {
  id: 'app'
  language: Language
  theme: ThemeMode
  units: UnitSystem
  goals: Goals
  profile: Profile
  rest: RestSettings
  ai: AiSettings
  barcodeEnabled: boolean
  /** Built-in ids plus custom labels for meal sections. */
  mealCategories: string[]
  dashboard: DashboardSettings
  onboardingCompleted: boolean
  installPromptDismissed: boolean
  backupReminderDismissedAt: string | null
  createdAt: string
  updatedAt: string
}

/** Local day key, always `YYYY-MM-DD` in the device time zone. */
export type DayKey = string

export interface DatedRecord {
  id: string
  date: DayKey
}

/* ------------------------------------------------------------------ workouts */

export type SetType = 'warmup' | 'normal' | 'drop' | 'failure'

export type LoadMode =
  | 'weight'
  | 'bodyweight'
  | 'weightedBodyweight'
  | 'assisted'
  | 'timed'
  | 'distance'

export interface WorkoutSet {
  id: string
  type: SetType
  /** External load in kg (barbell, dumbbell, machine, cable, band). */
  weightKg: number | null
  /** Added weight for weighted calisthenics, assistance for assisted exercises. */
  addedKg: number | null
  reps: number | null
  durationSec: number | null
  distanceKm: number | null
  rpe: number | null
  rir: number | null
  completed: boolean
}

export interface WorkoutExercise {
  id: string
  exerciseId: string
  /** Snapshot of the name so history never depends on the library. */
  name: string
  nameEn: string
  mode: LoadMode
  sets: WorkoutSet[]
  notes: string
  /** Exercises sharing a group number are a superset/circuit. */
  supersetGroup: number | null
  restSec: number | null
}

export interface WorkoutRecord extends DatedRecord {
  name: string
  notes: string
  exercises: WorkoutExercise[]
  startedAt: string
  endedAt: string | null
  completed: boolean
  routineId: string | null
  durationSec: number | null
  bodyweightKg: number | null
  createdAt: string
  updatedAt: string
}

export interface ActiveWorkoutState {
  id: 'current'
  workout: WorkoutRecord
  /** Epoch ms when the session started. */
  startedAtMs: number
  /** Epoch ms when paused, or null while running. */
  pausedAtMs: number | null
  /** Total paused time accumulated before the current pause. */
  pausedTotalMs: number
  updatedAt: string
}

export interface RoutineItem {
  id: string
  exerciseId: string
  sets: number
  repsLow: number
  repsHigh: number
  restSec: number | null
  notes: string
}

export interface RoutineRecord {
  id: string
  name: string
  description: string
  goal: string
  daysPerWeek: number
  items: RoutineItem[]
  builtinKey: string | null
  createdAt: string
  updatedAt: string
}

export interface PlannerEntry extends DatedRecord {
  routineId: string | null
  title: string
  createdAt: string
}

/* ----------------------------------------------------------------- nutrition */

export interface Nutrients {
  /** kcal per 100 g (food) or total (diary entry). `null` = unknown. */
  kcal: number | null
  protein: number | null
  carbs: number | null
  fat: number | null
  fiber: number | null
  sugar: number | null
  sodium: number | null
}

export type NutrientKey = keyof Nutrients

export const NUTRIENT_KEYS: NutrientKey[] = [
  'kcal',
  'protein',
  'carbs',
  'fat',
  'fiber',
  'sugar',
  'sodium',
]

export interface ServingOption {
  id: string
  label: string
  labelEn: string
  grams: number
}

export type FoodCategory =
  | 'protein'
  | 'carbs'
  | 'vegetables'
  | 'fruit'
  | 'dairy'
  | 'fats'
  | 'snacks'
  | 'drinks'
  | 'mixed'

export interface FoodRecord {
  id: string
  /** Primary display name (Hebrew). */
  name: string
  nameEn: string
  aliases: string[]
  per100: Nutrients
  servings: ServingOption[]
  category: FoodCategory
  /** Human-readable provenance, e.g. "USDA FoodData Central (SR Legacy)". */
  source: string
  /** True when values come from a documented reference table. */
  verified: boolean
  barcode: string | null
  kind: 'generic' | 'custom' | 'recipe' | 'imported'
  favorite: boolean
  createdAt: string
  updatedAt: string
}

export type MealKey = string

export interface DiaryEntry extends DatedRecord {
  meal: MealKey
  foodId: string | null
  name: string
  nameEn: string
  grams: number
  /** Values already scaled to the consumed grams. */
  nutrients: Nutrients
  quantityNote: string
  /** True when any value is an estimate rather than a label/reference value. */
  estimated: boolean
  source: 'food' | 'recipe' | 'quick' | 'scan' | 'manual'
  createdAt: string
  /** Legacy Stage 1 optional fields kept for backwards compatibility. */
  foodName?: string
  calories?: number
  protein?: number
  carbs?: number
  fat?: number
}

export interface RecipeIngredient {
  id: string
  foodId: string | null
  name: string
  grams: number
  per100: Nutrients
}

export interface RecipeRecord {
  id: string
  name: string
  ingredients: RecipeIngredient[]
  /** Number of servings the cooked recipe yields. */
  servings: number
  /** Optional cooked weight; when set, per-100 g is computed from it. */
  cookedWeightG: number | null
  notes: string
  createdAt: string
  updatedAt: string
}

export interface SavedMealItem {
  foodId: string | null
  name: string
  grams: number
  nutrients: Nutrients
}

export interface SavedMealRecord {
  id: string
  name: string
  items: SavedMealItem[]
  createdAt: string
  updatedAt: string
}

/* ---------------------------------------------------------------- body & activity */

export interface WeightRecord extends DatedRecord {
  kg: number
}

export interface MeasurementRecord extends DatedRecord {
  weightKg: number | null
  waistCm: number | null
  chestCm: number | null
  armCm: number | null
  thighCm: number | null
  bodyFatPct: number | null
}

export interface StepRecord extends DatedRecord {
  steps: number
}

export type ActivityType =
  | 'basketball'
  | 'football'
  | 'walking'
  | 'running'
  | 'cycling'
  | 'boxing'
  | 'strength'
  | 'custom'

export interface ActivityRecord extends DatedRecord {
  type: ActivityType
  customName: string
  minutes: number
  intensity: 'light' | 'moderate' | 'vigorous'
  distanceKm: number | null
  notes: string
  /** Optional estimate, always labelled as an estimate in the UI. */
  kcalEstimate: number | null
}

export interface BoxingSessionRecord extends DatedRecord {
  rounds: number
  roundSec: number
  restSec: number
  completedRounds: number
  totalSec: number
  preset: string
  notes: string
}

export interface RecoveryRecord extends DatedRecord {
  sleepHours: number | null
  energy: number | null
  soreness: number | null
  stress: number | null
  restDay: boolean
  waterMl: number | null
}

export interface ProgressPhoto {
  id: string
  date: DayKey
  dataUrl: string
  note: string
  createdAt: string
}
