import { useMemo, useState } from 'react'
import { useI18n } from '../../i18n/I18nProvider'
import { goBack, navigate } from '../../navigation'
import { Button, EmptyState, NumberField, ScreenHeader, Sheet, Toast } from '../../components/ui'
import { PlusIcon, SearchIcon, TrashIcon } from '../../components/icons'
import { listFoods, listRecipes, saveRecipe, deleteRecipe, saveDiaryEntry } from '../../db/nutrition'
import { useAsyncData } from '../../hooks/useAsyncData'
import { recipeNutrition, foodMatchesQuery, entryFromFood, isDuplicateEntry } from '../../lib/nutrition'
import { listDiary } from '../../db/nutrition'
import { createId } from '../../lib/id'
import { toDayKey } from '../../lib/format'
import { useSettings } from '../../state/SettingsProvider'
import type { FoodRecord, RecipeIngredient, RecipeRecord } from '../../db/types'

interface Draft {
  id: string
  name: string
  ingredients: RecipeIngredient[]
  servings: number
  cookedWeightG: number | null
  notes: string
  createdAt: string
  updatedAt: string
}

function emptyDraft(): Draft {
  const now = new Date().toISOString()
  return {
    id: createId('recipe'),
    name: '',
    ingredients: [],
    servings: 1,
    cookedWeightG: null,
    notes: '',
    createdAt: now,
    updatedAt: now,
  }
}

export function RecipesScreen() {
  const { t, formatNumber: fmt } = useI18n()
  const { settings } = useSettings()
  const { data: recipes, reload } = useAsyncData<RecipeRecord[]>(() => listRecipes(), [])
  const { data: foods } = useAsyncData<FoodRecord[]>(() => listFoods(), [])
  const [draft, setDraft] = useState<Draft | null>(null)
  const [picker, setPicker] = useState(false)
  const [query, setQuery] = useState('')
  const [grams, setGrams] = useState<number | null>(100)
  const [toast, setToast] = useState<string | null>(null)

  const nutrition = draft ? recipeNutrition(draft as RecipeRecord) : null
  const choices = useMemo(
    () => foods.filter((food) => foodMatchesQuery(food, query)).slice(0, 30),
    [foods, query],
  )

  const addIngredient = (food: FoodRecord) => {
    if (!draft || !grams || grams <= 0) return
    setDraft({
      ...draft,
      ingredients: [
        ...draft.ingredients,
        { id: createId('ing'), foodId: food.id, name: food.name, grams, per100: food.per100 },
      ],
    })
    setPicker(false)
    setQuery('')
    setGrams(100)
  }

  const save = async () => {
    if (!draft || !draft.name.trim()) return
    await saveRecipe({ ...draft, name: draft.name.trim() })
    setDraft(null)
    reload()
    setToast(t.nutrition.recipeSaved)
  }

  const logServing = async (recipe: RecipeRecord) => {
    const info = recipeNutrition(recipe)
    const fakeFood: FoodRecord = {
      id: recipe.id,
      name: recipe.name,
      nameEn: recipe.name,
      aliases: [],
      per100: info.per100 ?? { kcal: null, protein: null, carbs: null, fat: null, fiber: null, sugar: null, sodium: null },
      servings: [],
      category: 'mixed',
      source: '',
      verified: false,
      barcode: null,
      kind: 'recipe',
      favorite: false,
      createdAt: recipe.createdAt,
      updatedAt: recipe.updatedAt,
    }
    const date = toDayKey(new Date())
    const gramsPerServing =
      recipe.cookedWeightG && recipe.servings > 0 ? recipe.cookedWeightG / recipe.servings : info.totalGrams / info.servings
    const entry = entryFromFood(fakeFood, Math.max(1, Math.round(gramsPerServing)), settings.mealCategories[0] ?? 'breakfast', date)
    entry.source = 'recipe'
    entry.name = recipe.name
    const existing = await listDiary(date)
    if (isDuplicateEntry(entry, existing)) {
      setToast(t.nutrition.duplicate)
      return
    }
    await saveDiaryEntry(entry)
    setToast(t.nutrition.added)
  }

  return (
    <div className="mx-auto w-full max-w-md px-5 pb-6">
      <ScreenHeader
        title={t.nutrition.recipes}
        back={() => goBack('nutrition')}
        action={
          <Button onClick={() => setDraft(emptyDraft())}>
            <PlusIcon className="size-3.5" />
            {t.nutrition.newRecipe}
          </Button>
        }
      />

      {recipes.length === 0 && !draft ? (
        <EmptyState title={t.nutrition.noRecipes} body={t.nutrition.noRecipesBody} />
      ) : null}

      {draft ? (
        <section className="card mt-4 p-4">
          <label className="block">
            <span className="text-[11px] font-bold uppercase tracking-wide text-muted">
              {t.nutrition.recipeName}
            </span>
            <input
              value={draft.name}
              onChange={(event) => setDraft({ ...draft, name: event.target.value })}
              className="mt-1 w-full rounded-xl border border-line bg-bg/60 px-3 py-2.5 text-sm font-semibold"
            />
          </label>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <NumberField
              label={t.nutrition.servings}
              value={draft.servings}
              min={1}
              max={50}
              onChange={(value) => setDraft({ ...draft, servings: value ?? 1 })}
            />
            <NumberField
              label={`${t.nutrition.cookedWeight} (g)`}
              value={draft.cookedWeightG}
              min={0}
              onChange={(value) => setDraft({ ...draft, cookedWeightG: value })}
            />
          </div>

          <p className="mt-4 text-[11px] font-bold uppercase tracking-wide text-muted">
            {t.nutrition.ingredients}
          </p>
          <div className="mt-1.5 space-y-1.5">
            {draft.ingredients.map((ingredient) => (
              <div
                key={ingredient.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-line px-3 py-2"
              >
                <span className="min-w-0 flex-1 truncate text-[11px] font-bold">{ingredient.name}</span>
                <span className="text-[10px] font-semibold text-muted tabular-nums">
                  {fmt(ingredient.grams)} g
                </span>
                <button
                  type="button"
                  aria-label={t.common.delete}
                  onClick={() =>
                    setDraft({
                      ...draft,
                      ingredients: draft.ingredients.filter((entry) => entry.id !== ingredient.id),
                    })
                  }
                  className="text-muted transition hover:text-danger"
                >
                  <TrashIcon className="size-3.5" />
                </button>
              </div>
            ))}
          </div>
          <Button variant="ghost" full onClick={() => setPicker(true)}>
            <PlusIcon className="size-3.5" />
            {t.nutrition.addIngredient}
          </Button>

          {nutrition ? (
            <div className="mt-3 grid grid-cols-4 gap-1.5">
              {[
                { label: t.common.kcal, value: nutrition.perServing.kcal },
                { label: t.nutrition.protein, value: nutrition.perServing.protein },
                { label: t.nutrition.carbs, value: nutrition.perServing.carbs },
                { label: t.nutrition.fat, value: nutrition.perServing.fat },
              ].map((item) => (
                <div key={item.label} className="rounded-lg bg-elevated p-2 text-center">
                  <p className="text-[9px] uppercase text-muted">{item.label}</p>
                  <p className="text-xs font-extrabold tabular-nums">
                    {item.value === null ? '—' : fmt(item.value)}
                  </p>
                </div>
              ))}
            </div>
          ) : null}

          <div className="mt-3 flex gap-2">
            <Button variant="ghost" full onClick={() => setDraft(null)}>
              {t.common.cancel}
            </Button>
            <Button full onClick={() => void save()}>
              {t.nutrition.saveRecipe}
            </Button>
          </div>
        </section>
      ) : null}

      <div className="mt-4 space-y-2">
        {recipes.map((recipe) => {
          const info = recipeNutrition(recipe)
          return (
            <div key={recipe.id} className="card p-4">
              <p className="text-sm font-extrabold">{recipe.name}</p>
              <p className="mt-1 text-[10px] text-muted tabular-nums">
                {fmt(info.servings)} {t.nutrition.servings} · {fmt(info.totalGrams)} g
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <span className="chip">
                  {info.perServing.kcal === null ? '—' : fmt(info.perServing.kcal)} {t.common.kcal}
                </span>
                <span className="chip">
                  {t.nutrition.protein} {info.perServing.protein === null ? '—' : fmt(info.perServing.protein)}g
                </span>
              </div>
              <div className="mt-3 flex gap-2">
                <Button variant="ghost" onClick={() => void logServing(recipe)}>
                  {t.nutrition.addToDiary}
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => setDraft({ ...recipe, ingredients: [...recipe.ingredients] })}
                >
                  {t.common.edit}
                </Button>
                <button
                  type="button"
                  aria-label={t.nutrition.deleteRecipe}
                  onClick={() => void deleteRecipe(recipe.id).then(reload)}
                  className="ms-auto grid size-8 place-items-center rounded-full border border-line text-muted"
                >
                  <TrashIcon className="size-3.5" />
                </button>
              </div>
            </div>
          )
        })}
      </div>

      <Sheet open={picker} title={t.nutrition.addIngredient} onClose={() => setPicker(false)}>
        <NumberField label={t.nutrition.grams} value={grams} min={1} onChange={setGrams} suffix="g" />
        <label className="mt-3 flex items-center gap-2 rounded-xl border border-line bg-bg/60 px-3 py-2">
          <SearchIcon className="size-4 text-muted" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t.nutrition.searchFood}
            className="w-full bg-transparent text-sm outline-none"
          />
        </label>
        <div className="mt-2 space-y-1">
          {choices.map((food) => (
            <button
              key={food.id}
              type="button"
              onClick={() => addIngredient(food)}
              className="flex w-full items-center justify-between gap-2 rounded-lg border border-line px-3 py-2 text-start"
            >
              <span className="truncate text-[11px] font-bold">{food.name}</span>
              <span className="shrink-0 text-[10px] text-muted tabular-nums">
                {food.per100.kcal === null ? '—' : food.per100.kcal} /100g
              </span>
            </button>
          ))}
        </div>
      </Sheet>

      {toast ? <Toast message={toast} onDone={() => setToast(null)} /> : null}
      <button
        type="button"
        onClick={() => navigate('nutrition')}
        className="mt-4 w-full text-center text-[11px] font-bold text-muted"
      >
        {t.common.back}
      </button>
    </div>
  )
}
