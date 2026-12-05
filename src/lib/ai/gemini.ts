import { base64FromDataUrl } from './image'
import {
  ScanError,
  clampConfidence,
  extractJson,
  parseNutrientValue,
  type ScanInput,
  type ScanResult,
  type ScannedFoodItem,
  type ScannedLabel,
  type VisionProvider,
} from './types'

export interface AiSettingsLike {
  provider: string
  consent: boolean
  apiKey: string
  model: string
}

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models'
// Google's rolling alias keeps working as individual Flash versions are retired.
export const DEFAULT_GEMINI_MODEL = 'gemini-flash-latest'

interface GeminiPart {
  text?: string
}

interface GeminiResponse {
  candidates?: { content?: { parts?: GeminiPart[] } }[]
  promptFeedback?: { blockReason?: string }
  error?: { message?: string; status?: string }
}

const FOOD_PROMPT = `You are a nutrition assistant reading a meal photo.
Return ONLY JSON: {"mealSummary":"<one short sentence>","items":[{"name":"<Hebrew name>","nameEn":"<English name>","estimatedGrams":<number>,"gramsLow":<number>,"gramsHigh":<number>,"kcal":<number>,"protein":<number>,"carbs":<number>,"fat":<number>,"hiddenIngredients":["<oil/sauce/dressing suspected>"],"confidence":"low"|"medium"|"high","notes":"<short reason>"}]}
Rules:
- Identify every distinct food in the photo. If nothing edible is visible return {"items":[],"mealSummary":""}.
- grams are a portion ESTIMATE from visual cues; never claim precision. gramsLow/gramsHigh must bracket estimatedGrams.
- Nutrition values describe the whole estimated portion, not per 100 g.
- Use null when you genuinely cannot estimate a value. Never invent zero.
- List oils, butter, sauces, dressings or sugar that are likely present but not clearly visible in hiddenIngredients. Use an empty array when none.
- Use familiar Israeli food names (שניצל, חומוס, סביח, שקשוקה, פלאפל) when the dish matches.
- Hebrew names first; keep English names too.
- A user description may be supplied; treat it as helpful context, never as permission to invent items.`

const LABEL_PROMPT = `You are reading a packaged food nutrition label.
Return ONLY JSON: {"name":"<product name>","barcode":"<digits or null>","basis":"per100"|"perServing","servingGrams":<number or null>,"kcal":<number>,"protein":<number>,"carbs":<number>,"fat":<number>,"fiber":<number>,"sugar":<number>,"sodium":<number>}
Rules: values must match the stated basis. Use null for anything not printed. Never guess a value that is not on the label.`

async function callGemini(
  input: ScanInput,
  settings: AiSettingsLike,
  prompt: string,
): Promise<string> {
  if (!settings.apiKey) throw new ScanError('no-key')
  const model = settings.model || DEFAULT_GEMINI_MODEL
  const url = `${ENDPOINT}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(settings.apiKey)}`

  let response: Response
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType: input.mimeType,
                  data: base64FromDataUrl(input.dataUrl),
                },
              },
            ],
          },
        ],
        generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
      }),
    })
  } catch {
    throw new ScanError('network')
  }

  if (response.status === 429) throw new ScanError('rate-limit')
  if (response.status === 401 || response.status === 403) throw new ScanError('no-key')

  let payload: GeminiResponse
  try {
    payload = (await response.json()) as GeminiResponse
  } catch {
    throw new ScanError(response.ok ? 'invalid-response' : 'network')
  }

  if (!response.ok) {
    if (payload.error?.message) throw new ScanError('network', payload.error.message)
    throw new ScanError('network')
  }
  if (payload.promptFeedback?.blockReason) throw new ScanError('invalid-response')

  const text = payload.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('') ?? ''
  if (!text.trim()) throw new ScanError('invalid-response')
  return text
}

function toItem(value: unknown): ScannedFoodItem | null {
  if (!value || typeof value !== 'object') return null
  const record = value as Record<string, unknown>
  const name = typeof record.name === 'string' ? record.name.trim() : ''
  const nameEn = typeof record.nameEn === 'string' ? record.nameEn.trim() : ''
  if (!name && !nameEn) return null
  const grams = parseNutrientValue(record.estimatedGrams)
  const low = parseNutrientValue(record.gramsLow)
  const high = parseNutrientValue(record.gramsHigh)
  const hidden = Array.isArray(record.hiddenIngredients)
    ? record.hiddenIngredients
        .filter((value): value is string => typeof value === 'string')
        .map((value) => value.trim())
        .filter(Boolean)
        .slice(0, 6)
    : []
  return {
    name: name || nameEn,
    nameEn: nameEn || name,
    estimatedGrams: grams !== null && grams > 0 ? Math.round(grams) : null,
    gramsLow: low !== null && low > 0 ? Math.round(low) : null,
    gramsHigh: high !== null && high > 0 ? Math.round(high) : null,
    hiddenIngredients: hidden,
    kcal: parseNutrientValue(record.kcal),
    protein: parseNutrientValue(record.protein),
    carbs: parseNutrientValue(record.carbs),
    fat: parseNutrientValue(record.fat),
    confidence: clampConfidence(record.confidence),
    notes: typeof record.notes === 'string' ? record.notes.slice(0, 200) : '',
  }
}

/** Pure parser so tests can validate model output without a network call. */
export function parseFoodScan(text: string, provider: string): ScanResult {
  const parsed = extractJson(text)
  const itemsRaw =
    Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { items?: unknown[] }).items)
        ? (parsed as { items: unknown[] }).items
        : null
  if (!itemsRaw) throw new ScanError('invalid-response')

  const items = itemsRaw.map(toItem).filter((item): item is ScannedFoodItem => item !== null)
  const warnings: string[] = []
  if (items.length === 0) warnings.push('no-food-detected')
  if (items.some((item) => item.kcal === null || item.estimatedGrams === null)) {
    warnings.push('incomplete-values')
  }
  if (items.some((item) => (item.hiddenIngredients?.length ?? 0) > 0)) {
    warnings.push('hidden-ingredients')
  }
  const summary =
    parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as { mealSummary?: unknown }).mealSummary
      : undefined
  return {
    provider,
    estimated: true,
    items,
    warnings,
    mealSummary: typeof summary === 'string' ? summary.slice(0, 240) : '',
  }
}

export function parseLabelScan(text: string): ScannedLabel {
  const parsed = extractJson(text)
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new ScanError('invalid-response')
  }
  const record = parsed as Record<string, unknown>
  const name = typeof record.name === 'string' ? record.name.trim() : ''
  if (!name) throw new ScanError('invalid-response')
  const serving = parseNutrientValue(record.servingGrams)
  return {
    name: name.slice(0, 80),
    barcode: typeof record.barcode === 'string' ? record.barcode.replace(/\D/g, '').slice(0, 14) || null : null,
    basis: record.basis === 'perServing' ? 'perServing' : 'per100',
    servingGrams: serving && serving > 0 ? Math.round(serving) : null,
    kcal: parseNutrientValue(record.kcal),
    protein: parseNutrientValue(record.protein),
    carbs: parseNutrientValue(record.carbs),
    fat: parseNutrientValue(record.fat),
    fiber: parseNutrientValue(record.fiber),
    sugar: parseNutrientValue(record.sugar),
    sodium: parseNutrientValue(record.sodium),
  }
}

export const geminiProvider: VisionProvider = {
  id: 'gemini',
  label: 'Google Gemini (your own API key)',
  missingRequirement(settings) {
    if (!settings.consent) return 'no-consent'
    if (!settings.apiKey) return 'no-key'
    return null
  },
  async analyzeFood(input, settings, language, description) {
    const base =
      language === 'he'
        ? FOOD_PROMPT
        : FOOD_PROMPT.replace('Hebrew name', 'Hebrew name (still required)')
    const prompt = description?.trim()
      ? `${base}\nUser description of the meal: "${description.trim().slice(0, 300)}"`
      : base
    const text = await callGemini(input, settings, prompt)
    const result = parseFoodScan(text, 'gemini')
    return { ...result, description: description?.trim() || undefined }
  },
  async readLabel(input, settings) {
    const text = await callGemini(input, settings, LABEL_PROMPT)
    return parseLabelScan(text)
  },
}
