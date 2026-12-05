import { describe, expect, it } from 'vitest'
import {
  bmi,
  copyEntryToDate,
  entryFromFood,
  foodMatchesQuery,
  gramsFromServing,
  isDuplicateEntry,
  per100FromTotal,
  quickEntry,
  recipeNutrition,
  scaleNutrients,
  sumNutrients,
} from './nutrition'
import type { DiaryEntry, FoodRecord, Nutrients } from '../db/types'

const per100: Nutrients = {
  kcal: 200,
  protein: 10,
  carbs: 20,
  fat: 5,
  fiber: null,
  sugar: 3,
  sodium: 100,
}

const food: FoodRecord = {
  id: 'food-chicken',
  name: 'חזה עוף',
  nameEn: 'Chicken breast',
  aliases: ['עוף'],
  per100,
  servings: [{ id: 'unit', label: 'יחידה', labelEn: 'piece', grams: 150 }],
  category: 'protein',
  source: 'test',
  verified: false,
  barcode: null,
  kind: 'generic',
  favorite: false,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}

describe('nutrient scaling', () => {
  it('scales per-100 values and keeps unknown values unknown', () => {
    const scaled = scaleNutrients(per100, 150, true)
    expect(scaled.kcal).toBe(300)
    expect(scaled.protein).toBe(15)
    expect(scaled.fiber).toBeNull()
  })

  it('converts a total back to per-100 g', () => {
    const total = scaleNutrients(per100, 250)
    const back = per100FromTotal(total, 250)
    expect(back.kcal).toBe(200)
    expect(back.protein).toBe(10)
  })

  it('returns empty values for an invalid weight', () => {
    expect(per100FromTotal(per100, 0).kcal).toBeNull()
    expect(scaleNutrients(per100, 0).kcal).toBe(0)
  })

  it('computes serving grams', () => {
    expect(gramsFromServing(food.servings[0]!, 2)).toBe(300)
    expect(gramsFromServing(food.servings[0]!, 0)).toBeNull()
  })
})

describe('daily totals', () => {
  const entry = (kcal: number | null, protein: number | null): { nutrients: Nutrients } => ({
    nutrients: { ...per100, kcal, protein },
  })

  it('sums known values and reports partial and unknown keys', () => {
    const totals = sumNutrients([entry(300, null), entry(200, 20)])
    expect(totals.totals.kcal).toBe(500)
    expect(totals.totals.protein).toBe(20)
    expect(totals.partial).toContain('protein')
    expect(totals.unknown).toContain('fiber')
    expect(totals.entryCount).toBe(2)
    expect(totals.hasEntries).toBe(true)
  })

  it('returns nulls for an empty day instead of zeros', () => {
    const totals = sumNutrients([])
    expect(totals.totals.kcal).toBeNull()
    expect(totals.hasEntries).toBe(false)
  })
})

describe('diary entries', () => {
  const date = '2026-06-10'
  const now = new Date('2026-06-10T08:00:00.000Z')

  it('builds a food entry with scaled values', () => {
    const entry = entryFromFood(food, 150, 'lunch', date, now)
    expect(entry.grams).toBe(150)
    expect(entry.nutrients.kcal).toBe(300)
    expect(entry.source).toBe('food')
    expect(entry.estimated).toBe(false)
    expect(entry.date).toBe(date)
  })

  it('detects a duplicate in the same meal with the same weight', () => {
    const first = entryFromFood(food, 150, 'lunch', date, now)
    const duplicate: DiaryEntry = { ...first, id: 'other-id' }
    expect(isDuplicateEntry(duplicate, [first])).toBe(true)

    const differentMeal: DiaryEntry = { ...first, id: 'third', meal: 'dinner' }
    expect(isDuplicateEntry(differentMeal, [first])).toBe(false)
  })

  it('keeps quick entries free of invented values', () => {
    const entry = quickEntry(
      { kcal: 250, protein: null, carbs: 30, fat: null },
      'snacks',
      date,
      'ביניים',
      now,
    )
    expect(entry.nutrients.kcal).toBe(250)
    expect(entry.nutrients.protein).toBeNull()
    expect(entry.nutrients.fiber).toBeNull()
  })

  it('copies an entry to a new date with a new id', () => {
    const source = entryFromFood(food, 100, 'lunch', '2026-06-09', now)
    const copy = copyEntryToDate(source, date, now)
    expect(copy.date).toBe(date)
    expect(copy.id).not.toBe(source.id)
    expect(copy.meal).toBe('lunch')
    expect(copy.grams).toBe(100)
  })
})

describe('recipes', () => {
  it('computes per-serving values from ingredients', () => {
    const info = recipeNutrition({
      id: 'r1',
      name: 'עוף ואורז',
      ingredients: [
        { id: 'i1', foodId: food.id, name: food.name, grams: 200, per100 },
        { id: 'i2', foodId: null, name: 'אורז', grams: 100, per100: { ...per100, kcal: 130 } },
      ],
      servings: 2,
      cookedWeightG: null,
      notes: '',
      createdAt: '',
      updatedAt: '',
    })
    expect(info.totalGrams).toBe(300)
    expect(info.total.kcal).toBe(530)
    expect(info.perServing.kcal).toBe(265)
    expect(info.per100?.kcal).toBe(176.67)
  })
})

describe('search and helpers', () => {
  it('matches Hebrew names, English names and aliases', () => {
    expect(foodMatchesQuery(food, 'עוף')).toBe(true)
    expect(foodMatchesQuery(food, 'chicken')).toBe(true)
    expect(foodMatchesQuery(food, 'בקר')).toBe(false)
  })

  it('computes BMI only from real values', () => {
    expect(bmi(80, 180)).toBe(24.7)
    expect(bmi(null, 180)).toBeNull()
    expect(bmi(80, null)).toBeNull()
  })
})
