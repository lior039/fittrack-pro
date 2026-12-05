import type {
  DiaryEntry,
  FoodRecord,
  Nutrients,
  NutrientKey,
  RecipeRecord,
  ServingOption,
} from '../db/types'
import { NUTRIENT_KEYS } from '../db/types'
import { roundTo } from './format'

export const EMPTY_NUTRIENTS: Nutrients = {
  kcal: null,
  protein: null,
  carbs: null,
  fat: null,
  fiber: null,
  sugar: null,
  sodium: null,
}

const DIGITS: Record<NutrientKey, number> = {
  kcal: 0,
  protein: 1,
  carbs: 1,
  fat: 1,
  fiber: 1,
  sugar: 1,
  sodium: 0,
}

export function emptyNutrients(): Nutrients {
  return { ...EMPTY_NUTRIENTS }
}

/** Scales per-100 g values to a consumed weight. Unknown stays unknown. */
export function scaleNutrients(per100: Nutrients, grams: number, digits = false): Nutrients {
  const factor = Number.isFinite(grams) && grams > 0 ? grams / 100 : 0
  const result = {} as Nutrients
  for (const key of NUTRIENT_KEYS) {
    const value = per100[key]
    result[key] =
      value === null || !Number.isFinite(value)
        ? null
        : roundTo(value * factor, digits ? DIGITS[key] : 2)
  }
  return result
}

/** Per-100 g values from a total amount. */
export function per100FromTotal(total: Nutrients, grams: number): Nutrients {
  if (!Number.isFinite(grams) || grams <= 0) return emptyNutrients()
  const factor = 100 / grams
  const result = {} as Nutrients
  for (const key of NUTRIENT_KEYS) {
    const value = total[key]
    result[key] = value === null ? null : roundTo(value * factor, 2)
  }
  return result
}

export interface NutrientTotals {
  /** Sum of known values. A key is `null` only when nothing was known. */
  totals: Nutrients
  /** Keys where at least one entry had an unknown value (totals are a minimum). */
  partial: NutrientKey[]
  /** Keys with no known value at all. */
  unknown: NutrientKey[]
  entryCount: number
  /** True when at least one diary entry exists for the day. */
  hasEntries: boolean
}

export function sumNutrients(entries: { nutrients: Nutrients }[]): NutrientTotals {
  const totals = {} as Nutrients
  const partial: NutrientKey[] = []
  const unknown: NutrientKey[] = []

  for (const key of NUTRIENT_KEYS) {
    let total = 0
    let known = 0
    let missing = 0
    for (const entry of entries) {
      const value = entry.nutrients[key]
      if (value === null || value === undefined || !Number.isFinite(value)) {
        missing += 1
      } else {
        total += value
        known += 1
      }
    }
    totals[key] = known === 0 ? null : roundTo(total, DIGITS[key])
    if (known === 0) unknown.push(key)
    else if (missing > 0) partial.push(key)
  }

  return {
    totals,
    partial,
    unknown,
    entryCount: entries.length,
    hasEntries: entries.length > 0,
  }
}

export function addNutrients(a: Nutrients, b: Nutrients): Nutrients {
  const result = {} as Nutrients
  for (const key of NUTRIENT_KEYS) {
    const left = a[key]
    const right = b[key]
    if (left === null && right === null) result[key] = null
    else result[key] = roundTo((left ?? 0) + (right ?? 0), DIGITS[key])
  }
  return result
}

export function entryFromFood(
  food: Pick<FoodRecord, 'id' | 'name' | 'nameEn' | 'per100'>,
  grams: number,
  meal: string,
  date: string,
  now = new Date(),
): DiaryEntry {
  return {
    id: `${date}-${food.id}-${Math.round(grams * 10)}-${now.getTime().toString(36)}`,
    date,
    meal,
    foodId: food.id,
    name: food.name,
    nameEn: food.nameEn,
    grams,
    nutrients: scaleNutrients(food.per100, grams, true),
    quantityNote: '',
    estimated: false,
    source: 'food',
    createdAt: now.toISOString(),
  }
}

export function quickEntry(
  values: { kcal: number | null; protein: number | null; carbs: number | null; fat: number | null; fiber?: number | null },
  meal: string,
  date: string,
  name: string,
  now = new Date(),
): DiaryEntry {
  return {
    id: `${date}-quick-${now.getTime().toString(36)}`,
    date,
    meal,
    foodId: null,
    name,
    nameEn: name,
    grams: 0,
    nutrients: {
      kcal: values.kcal,
      protein: values.protein,
      carbs: values.carbs,
      fat: values.fat,
      fiber: values.fiber ?? null,
      sugar: null,
      sodium: null,
    },
    quantityNote: '',
    estimated: false,
    source: 'quick',
    createdAt: now.toISOString(),
  }
}

export function servingGrams(serving: ServingOption): number | null {
  return Number.isFinite(serving.grams) && serving.grams > 0 ? serving.grams : null
}

export function gramsFromServing(serving: ServingOption, quantity: number): number | null {
  const grams = servingGrams(serving)
  if (grams === null || !Number.isFinite(quantity) || quantity <= 0) return null
  return roundTo(grams * quantity, 1)
}

/** Diaries must never contain two identical entries added in the same second. */
export function isDuplicateEntry(candidate: DiaryEntry, entries: DiaryEntry[]): boolean {
  return entries.some(
    (entry) =>
      entry.id !== candidate.id &&
      entry.date === candidate.date &&
      entry.meal === candidate.meal &&
      entry.foodId === candidate.foodId &&
      Math.abs(entry.grams - candidate.grams) < 0.05,
  )
}

export interface RecipeNutrition {
  totalGrams: number
  total: Nutrients
  perServing: Nutrients
  per100: Nutrients | null
  servings: number
}

export function recipeNutrition(recipe: RecipeRecord): RecipeNutrition {
  const totalGrams = roundTo(
    recipe.ingredients.reduce((sum, ingredient) => sum + (ingredient.grams || 0), 0),
    1,
  )
  let total = emptyNutrients()
  for (const ingredient of recipe.ingredients) {
    total = addNutrients(total, scaleNutrients(ingredient.per100, ingredient.grams, true))
  }
  const servings = Math.max(1, Math.round(recipe.servings) || 1)
  const perServing = {} as Nutrients
  for (const key of NUTRIENT_KEYS) {
    const value = total[key]
    perServing[key] = value === null ? null : roundTo(value / servings, DIGITS[key])
  }
  const base = recipe.cookedWeightG && recipe.cookedWeightG > 0 ? recipe.cookedWeightG : totalGrams
  return {
    totalGrams,
    total,
    perServing,
    per100: base > 0 ? per100FromTotal(total, base) : null,
    servings,
  }
}

export function kcalFromMacros(nutrients: Nutrients): number | null {
  if (nutrients.protein === null && nutrients.carbs === null && nutrients.fat === null) return null
  return Math.round(
    (nutrients.protein ?? 0) * 4 + (nutrients.carbs ?? 0) * 4 + (nutrients.fat ?? 0) * 9,
  )
}

export function bmi(weightKg: number | null, heightCm: number | null): number | null {
  if (!weightKg || !heightCm || weightKg <= 0 || heightCm <= 0) return null
  return roundTo(weightKg / (heightCm / 100) ** 2, 1)
}

const HEBREW_NORMALIZE = /["'׳״]/g

export function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .replace(HEBREW_NORMALIZE, '')
    .replace(/[\u05B0-\u05C7]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function foodMatchesQuery(food: FoodRecord, query: string): boolean {
  const needle = normalizeSearch(query)
  if (!needle) return true
  const haystack = [food.name, food.nameEn, ...food.aliases].map(normalizeSearch)
  const words = needle.split(' ')
  return haystack.some((candidate) => words.every((word) => candidate.includes(word)))
}

export function mealTotals(entries: DiaryEntry[], meal: string): NutrientTotals {
  return sumNutrients(entries.filter((entry) => entry.meal === meal))
}

/** Park a diary entry's values for the copy-meal feature. */
export function copyEntryToDate(entry: DiaryEntry, date: string, now = new Date()): DiaryEntry {
  return {
    ...entry,
    id: `${date}-${entry.meal}-${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    date,
    createdAt: now.toISOString(),
  }
}
