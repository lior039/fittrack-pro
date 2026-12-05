import type { FoodCategory, ServingOption } from '../db/types'

export const FOOD_SOURCE =
  'Approximate reference values (USDA FoodData Central, SR Legacy) per 100 g, rounded. Verify against your own product label.'

/**
 * Israeli composite dishes are household-style estimates, not laboratory
 * values: the name and the source field say so, and the UI never presents them
 * as verified label data.
 */
export const DISH_SOURCE =
  'Household recipe estimate per 100 g (typical Israeli preparation). Approximate — adjust to your own recipe.'

/** kcal, protein, carbs, fat, fiber, sugar, sodium per 100 g. `null` = unknown. */
export type Values = [
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
]

export type Row = [
  id: string,
  he: string,
  en: string,
  category: FoodCategory,
  aliases: string[],
  values: Values,
  servings?: ServingOption[],
]

export const serving = (id: string, he: string, en: string, grams: number): ServingOption => ({
  id,
  label: he,
  labelEn: en,
  grams,
})

export const unit = (he: string, en: string, grams: number) => [serving('unit', he, en, grams)]

/** Marks a row as a composite dish with the estimate source. */
export type DishRow = Row
