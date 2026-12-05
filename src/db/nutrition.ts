import { BUILTIN_FOODS } from '../data/foods'
import { createId } from '../lib/id'
import { deleteRecord, putRecord, readAll, putMany } from './index'
import type {
  DiaryEntry,
  FoodRecord,
  RecipeRecord,
  SavedMealRecord,
} from './types'

/**
 * Seeds any missing built-in foods. User-added and edited foods are never
 * overwritten, and a partially populated store still gets the full library.
 */
export async function ensureFoodLibrary(dbName?: string): Promise<void> {
  const existing = await readAll<FoodRecord>('foods', dbName)
  const ids = new Set(existing.map((food) => food.id))
  const missing = BUILTIN_FOODS.filter((food) => !ids.has(food.id))
  if (missing.length === 0) return
  await putMany('foods', missing, dbName)
}

export async function listFoods(dbName?: string): Promise<FoodRecord[]> {
  await ensureFoodLibrary(dbName)
  const foods = await readAll<FoodRecord>('foods', dbName)
  return foods.sort((a, b) => {
    if (a.favorite !== b.favorite) return a.favorite ? -1 : 1
    return a.name.localeCompare(b.name, 'he')
  })
}

export async function saveFood(food: FoodRecord, dbName?: string): Promise<void> {
  await putRecord('foods', { ...food, updatedAt: new Date().toISOString() }, dbName)
}

export async function deleteFood(id: string, dbName?: string): Promise<void> {
  await deleteRecord('foods', id, dbName)
}

export async function toggleFoodFavorite(food: FoodRecord, dbName?: string): Promise<void> {
  await saveFood({ ...food, favorite: !food.favorite }, dbName)
}

export async function listDiary(date: string, dbName?: string): Promise<DiaryEntry[]> {
  const entries = await readAll<DiaryEntry>('diary', dbName)
  return entries
    .filter((entry) => entry.date === date)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

export async function listAllDiary(dbName?: string): Promise<DiaryEntry[]> {
  return readAll<DiaryEntry>('diary', dbName)
}

export async function saveDiaryEntry(entry: DiaryEntry, dbName?: string): Promise<void> {
  await putRecord('diary', entry, dbName)
}

export async function deleteDiaryEntry(id: string, dbName?: string): Promise<void> {
  await deleteRecord('diary', id, dbName)
}

export async function listRecipes(dbName?: string): Promise<RecipeRecord[]> {
  const recipes = await readAll<RecipeRecord>('recipes', dbName)
  return recipes.sort((a, b) => a.name.localeCompare(b.name, 'he'))
}

export async function saveRecipe(recipe: RecipeRecord, dbName?: string): Promise<void> {
  await putRecord('recipes', { ...recipe, updatedAt: new Date().toISOString() }, dbName)
}

export async function deleteRecipe(id: string, dbName?: string): Promise<void> {
  await deleteRecord('recipes', id, dbName)
}

export async function listSavedMeals(dbName?: string): Promise<SavedMealRecord[]> {
  return readAll<SavedMealRecord>('meals', dbName)
}

export async function saveSavedMeal(meal: SavedMealRecord, dbName?: string): Promise<void> {
  await putRecord('meals', { ...meal, updatedAt: new Date().toISOString() }, dbName)
}

export async function deleteSavedMeal(id: string, dbName?: string): Promise<void> {
  await deleteRecord('meals', id, dbName)
}

/** Creates an empty recipe shell; the UI fills in ingredients. */
export function newRecipe(name: string): RecipeRecord {
  const now = new Date().toISOString()
  return {
    id: createId('recipe'),
    name,
    ingredients: [],
    servings: 1,
    cookedWeightG: null,
    notes: '',
    createdAt: now,
    updatedAt: now,
  }
}
