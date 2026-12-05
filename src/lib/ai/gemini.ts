import { base64FromDataUrl } from './image'
import {
  ScanError,
  clampConfidence,
  extractJson,
  parseNutrientValue,
  type ScanDiagnostics,
  type ScanErrorCode,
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

export const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta'

/**
 * gemini-2.0-flash (the 1.1.0 default) was shut down by Google on 2026-06-01,
 * so every request answered 404 NOT_FOUND. Keep a current GA Flash model as the
 * default and migrate retired model ids found in stored settings.
 */
export const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash'

/** Tried in order when the stored model is missing or retired. */
export const GEMINI_MODEL_FALLBACKS = [
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
]

/** Documented shutdowns: https://ai.google.dev/gemini-api/docs/deprecations */
const RETIRED_MODELS = new Set([
  'gemini-2.0-flash',
  'gemini-2.0-flash-001',
  'gemini-2.0-flash-exp',
  'gemini-2.0-flash-lite',
  'gemini-2.0-flash-lite-001',
  'gemini-1.5-flash',
  'gemini-1.5-flash-001',
  'gemini-1.5-flash-002',
  'gemini-1.5-pro',
  'gemini-1.5-pro-001',
  'gemini-1.5-pro-002',
  'gemini-pro',
  'gemini-pro-vision',
])

const REQUEST_TIMEOUT_MS = 45_000
const MODELS_TIMEOUT_MS = 20_000

/** 1x1 transparent PNG, used only by the connection test. */
const TEST_IMAGE_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg=='

interface GeminiPart {
  text?: string
}

interface GeminiResponse {
  candidates?: {
    content?: { parts?: GeminiPart[] }
    finishReason?: string
  }[]
  promptFeedback?: { blockReason?: string }
  error?: { code?: number; message?: string; status?: string }
}

interface ListedGeminiModel {
  id: string
  displayName: string
  methods: string[]
}

export interface GeminiModelList {
  models: string[]
  all: ListedGeminiModel[]
}

export interface GeminiConnectionResult {
  ok: boolean
  model: string
  latencyMs: number
  models: string[]
  code?: ScanErrorCode
  message?: string
  diagnostics: ScanDiagnostics
}

const FOOD_PROMPT = `You are a nutrition assistant reading a meal photo.
Return ONLY JSON: {"mealSummary":"<one short sentence>","items":[{"name":"<Hebrew name>","nameEn":"<English name>","estimatedGrams":<number>,"gramsLow":<number>,"gramsHigh":<number>,"kcal":<number>,"protein":<number>,"carbs":<number>,"fat":<number>,"hiddenIngredients":["<oil/sauce/dressing suspected>"],"confidence":"low"|"medium"|"high","notes":"<short reason>"}]}
Rules:
- Identify every distinct food in the photo. If nothing edible is visible return {"items":[],"mealSummary":""}.
- grams are a portion ESTIMATE from visual cues; never claim precision. gramsLow/gramsHigh must bracket estimatedGrams.
- Nutrition values describe the whole estimated portion, not per 100 g.
- Use null when you genuinely cannot estimate a value. Never invent zero.
- List oils, butter, sauces, dressings or sugar that are likely present but not clearly visible in hiddenIngredients. Use an empty array when none.
- Use familiar Israeli food names (שניצל, חומוס, סביח, שקשוקה, פלפל) when the dish matches.
- Hebrew names first; keep English names too.
- A user description may be supplied; treat it as helpful context, never as permission to invent items.`

const LABEL_PROMPT = `You are reading a packaged food nutrition label.
Return ONLY JSON: {"name":"<product name>","barcode":"<digits or null>","basis":"per100"|"perServing","servingGrams":<number or null>,"kcal":<number>,"protein":<number>,"carbs":<number>,"fat":<number>,"fiber":<number>,"sugar":<number>,"sodium":<number>}
Rules: values must match the stated basis. Use null for anything not printed. Never guess a value that is not on the label.`

/** Strips a leading models/ prefix and migrates documented-retired ids. */
export function normalizeModelId(value: string | undefined | null): string {
  const raw = (value ?? '').trim().replace(/^models\//, '')
  if (!raw) return DEFAULT_GEMINI_MODEL
  if (RETIRED_MODELS.has(raw)) return DEFAULT_GEMINI_MODEL
  return raw
}

export function isRetiredModel(value: string | undefined | null): boolean {
  const raw = (value ?? '').trim().replace(/^models\//, '')
  return RETIRED_MODELS.has(raw)
}

/** Keeps keys and URLs out of anything shown on screen or copied to support. */
export function sanitizeProviderMessage(message: string, apiKey?: string): string {
  let out = (message ?? '').replace(/\s+/g, ' ').trim()
  if (apiKey && apiKey.length > 3) out = out.split(apiKey).join('[redacted]')
  out = out.replace(/\b(?:AIza|AQ\.)[0-9A-Za-z._-]{8,}/g, '[redacted]').replace(/key=[^&\s]+/gi, 'key=[redacted]')
  return out.slice(0, 300)
}

function buildDiagnostics(partial: Partial<ScanDiagnostics> & { model: string }): ScanDiagnostics {
  return {
    endpoint: partial.endpoint ?? 'generativelanguage.googleapis.com',
    model: partial.model,
    status: partial.status ?? null,
    durationMs: partial.durationMs ?? 0,
    requestBytes: partial.requestBytes ?? 0,
    responseBytes: partial.responseBytes ?? 0,
    errorStatus: partial.errorStatus ?? null,
    errorMessage: partial.errorMessage ?? null,
    online: partial.online ?? true,
    at: partial.at ?? new Date().toISOString(),
  }
}

function codeForStatus(status: number, payload: GeminiResponse | null): ScanErrorCode {
  const message = (payload?.error?.message ?? '').toLowerCase()
  const errorStatus = payload?.error?.status ?? ''
  if (status === 400) {
    if (message.includes('api key not valid') || message.includes('api_key_invalid')) return 'no-key'
    if (message.includes('api key expired') || message.includes('api key expired')) return 'no-key'
    if (message.includes('unsupported mime') || message.includes('invalid file data')) return 'unsupported-image'
    return 'bad-request'
  }
  if (status === 401) return 'auth'
  if (status === 403) return 'forbidden'
  if (status === 404) return 'model-not-found'
  if (status === 429) return 'rate-limit'
  if (status === 408 || status === 504) return 'timeout'
  if (status >= 500) return 'server'
  if (errorStatus === 'RESOURCE_EXHAUSTED') return 'rate-limit'
  if (errorStatus === 'UNAVAILABLE') return 'server'
  if (errorStatus === 'INVALID_ARGUMENT') return 'bad-request'
  if (errorStatus === 'NOT_FOUND') return 'model-not-found'
  return 'server'
}

interface GenerationOutcome {
  payload: GeminiResponse
  model: string
  diagnostics: ScanDiagnostics
}

async function requestGeneration(
  apiKey: string,
  model: string,
  body: unknown,
  timeoutMs: number,
): Promise<GenerationOutcome> {
  const startedAt = Date.now()
  const serialized = JSON.stringify(body)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  let response: Response
  try {
    response = await fetch(`${GEMINI_API_BASE}/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      // The key travels in a header, never in the URL, so it cannot leak into
      // history, proxies, screenshots or copied diagnostics.
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: serialized,
      signal: controller.signal,
    })
  } catch (cause) {
    clearTimeout(timer)
    const aborted = controller.signal.aborted
    const durationMs = Date.now() - startedAt
    const online = typeof navigator === 'undefined' ? true : navigator.onLine !== false
    throw new ScanError(aborted ? 'timeout' : 'network', undefined, {
      model,
      status: null,
      diagnostics: buildDiagnostics({
        model,
        durationMs,
        requestBytes: serialized.length,
        online,
        errorMessage: aborted ? 'request aborted after timeout' : 'fetch rejected (offline, DNS, TLS or CORS)',
      }),
    })
  }
  clearTimeout(timer)

  const durationMs = Date.now() - startedAt
  const raw = await response.text().catch(() => '')
  let payload: GeminiResponse | null = null
  if (raw.trim()) {
    try {
      payload = JSON.parse(raw) as GeminiResponse
    } catch {
      payload = null
    }
  }

  const diagnostics = buildDiagnostics({
    model,
    status: response.status,
    durationMs,
    requestBytes: serialized.length,
    responseBytes: raw.length,
    errorStatus: payload?.error?.status ?? null,
    errorMessage: payload?.error?.message ? sanitizeProviderMessage(payload.error.message, apiKey) : null,
  })

  if (!response.ok || payload?.error) {
    const status = payload?.error?.code ?? response.status
    const code = codeForStatus(status, payload)
    clearTimeout(timer)
    const safeMessage = payload?.error?.message
      ? sanitizeProviderMessage(payload.error.message, apiKey)
      : undefined
    throw new ScanError(code, safeMessage, { status, model, diagnostics })
  }

  if (!payload) throw new ScanError('invalid-response', undefined, { model, diagnostics })
  return { payload, model, diagnostics }
}

async function callGemini(
  input: ScanInput,
  settings: AiSettingsLike,
  prompt: string,
): Promise<{ text: string; model: string; diagnostics: ScanDiagnostics }> {
  const apiKey = settings.apiKey.trim()
  if (!apiKey) throw new ScanError('no-key')
  const model = normalizeModelId(settings.model)

  const { payload, diagnostics } = await requestGeneration(
    apiKey,
    model,
    {
      contents: [
        {
          role: 'user',
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType: input.mimeType === 'image/png' ? 'image/png' : 'image/jpeg',
                data: base64FromDataUrl(input.dataUrl),
              },
            },
          ],
        },
      ],
      generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
    },
    REQUEST_TIMEOUT_MS,
  )

  if (payload.promptFeedback?.blockReason) {
    throw new ScanError('blocked', payload.promptFeedback.blockReason, { model, diagnostics })
  }

  const candidate = payload.candidates?.[0]
  const text = candidate?.content?.parts?.map((part) => part.text ?? '').join('') ?? ''
  if (!text.trim()) {
    const reason = candidate?.finishReason ? ` (finishReason: ${candidate.finishReason})` : ''
    throw new ScanError('invalid-response', `empty candidate${reason}`, { model, diagnostics })
  }
  return { text, model, diagnostics }
}

/** Reads the model catalogue so the app can pick a model that actually exists. */
export async function listGeminiModels(apiKey: string): Promise<GeminiModelList> {
  if (!apiKey.trim()) throw new ScanError('no-key')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), MODELS_TIMEOUT_MS)
  let response: Response
  try {
    response = await fetch(`${GEMINI_API_BASE}/models?pageSize=200`, {
      headers: { 'x-goog-api-key': apiKey.trim() },
      signal: controller.signal,
    })
  } catch (cause) {
    clearTimeout(timer)
    throw new ScanError(controller.signal.aborted ? 'timeout' : 'network', undefined, {
      status: null,
      detail: sanitizeProviderMessage(String(cause), apiKey),
    })
  } finally {
    clearTimeout(timer)
  }

  const raw = await response.text().catch(() => '')
  let payload: { models?: { name?: string; displayName?: string; supportedGenerationMethods?: string[] }[]; error?: { message?: string; status?: string; code?: number } } | null = null
  if (raw.trim()) {
    try {
      payload = JSON.parse(raw)
    } catch {
      payload = null
    }
  }

  if (!response.ok || payload?.error) {
    const status = payload?.error?.code ?? response.status
    const safeMessage = payload?.error?.message ? sanitizeProviderMessage(payload.error.message, apiKey) : undefined
    throw new ScanError(codeForStatus(status, payload as GeminiResponse), safeMessage, {
      status,
      detail: safeMessage,
    })
  }

  const all: ListedGeminiModel[] = (payload?.models ?? [])
    .map((entry) => ({
      id: (entry.name ?? '').replace(/^models\//, ''),
      displayName: entry.displayName ?? '',
      methods: entry.supportedGenerationMethods ?? [],
    }))
    .filter((entry) => entry.id.length > 0)

  return { models: filterChatModels(all).map((entry) => entry.id), all }
}

const NON_CHAT = /embedding|tts|live|transcribe|image|omni|decision|robotics|computer|learnlm|gemma|veo|imagen|nano|aqa|text-bison|chat-bison/

export function filterChatModels(models: ListedGeminiModel[]): ListedGeminiModel[] {
  const rank = (id: string) => {
    const fallback = GEMINI_MODEL_FALLBACKS.indexOf(id)
    if (fallback >= 0) return fallback
    const version = Number(id.match(/gemini-(\d+(?:\.\d+)?)/)?.[1] ?? 0)
    return 100 - version
  }
  return models
    .filter((entry) => entry.methods.includes('generateContent'))
    .filter((entry) => !NON_CHAT.test(entry.id))
    .filter((entry) => entry.id.startsWith('gemini-'))
    .filter((entry) => !RETIRED_MODELS.has(entry.id))
    .sort((a, b) => rank(a.id) - rank(b.id) || a.id.localeCompare(b.id))
}

export function pickModel(preferred: string, discovered: string[]): string {
  const normalized = normalizeModelId(preferred)
  if (discovered.includes(normalized)) return normalized
  const fallback = GEMINI_MODEL_FALLBACKS.find((model) => discovered.includes(model))
  if (fallback) return fallback
  return discovered[0] ?? normalized
}

/**
 * Verifies the key with a ListModels call and a tiny real multimodal request.
 * Nothing personal is sent: the image is a generated 1x1 pixel.
 */
export async function testGeminiConnection(
  apiKey: string,
  preferredModel: string,
): Promise<GeminiConnectionResult> {
  const startedAt = Date.now()
  const key = apiKey.trim()
  if (!key) {
    const diagnostics = buildDiagnostics({ model: normalizeModelId(preferredModel) })
    return { ok: false, model: normalizeModelId(preferredModel), latencyMs: 0, models: [], code: 'no-key', message: 'no api key', diagnostics }
  }

  let discovered: GeminiModelList
  try {
    discovered = await listGeminiModels(key)
  } catch (cause) {
    const error = cause instanceof ScanError ? cause : new ScanError('network')
    const diagnostics = error.diagnostics ?? buildDiagnostics({
      model: normalizeModelId(preferredModel),
      durationMs: Date.now() - startedAt,
      errorMessage: error.message ? sanitizeProviderMessage(error.message, key) : null,
      online: typeof navigator === 'undefined' ? true : navigator.onLine !== false,
    })
    return {
      ok: false,
      model: normalizeModelId(preferredModel),
      latencyMs: Date.now() - startedAt,
      models: [],
      code: error.code,
      message: error.detail ?? diagnostics.errorMessage ?? undefined,
      diagnostics,
    }
  }

  const candidates = discovered.models.length > 0 ? discovered.models.slice(0, 4) : [normalizeModelId(preferredModel)]
  let lastError: ScanError | null = null
  for (const model of candidates) {
    try {
      const { payload, diagnostics } = await requestGeneration(
        key,
        model,
        {
          contents: [
            {
              role: 'user',
              parts: [
                { text: 'This is a connection test. Reply only with JSON {"ok":true}.' },
                { inlineData: { mimeType: 'image/png', data: TEST_IMAGE_BASE64 } },
              ],
            },
          ],
          generationConfig: { temperature: 0, responseMimeType: 'application/json', maxOutputTokens: 64 },
        },
        MODELS_TIMEOUT_MS,
      )
      const text = payload.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('') ?? ''
      if (!text.trim()) continue
      return {
        ok: true,
        model,
        latencyMs: Date.now() - startedAt,
        models: discovered.models,
        diagnostics,
      }
    } catch (cause) {
      const error = cause instanceof ScanError ? cause : new ScanError('network')
      lastError = error
      if (error.code !== 'model-not-found' && error.code !== 'bad-request') break
    }
  }

  const fallbackModel = candidates[0] ?? normalizeModelId(preferredModel)
  const diagnostics = lastError?.diagnostics ?? buildDiagnostics({
    model: fallbackModel,
    durationMs: Date.now() - startedAt,
  })
  return {
    ok: false,
    model: fallbackModel,
    latencyMs: Date.now() - startedAt,
    models: discovered.models,
    code: lastError?.code ?? 'invalid-response',
    message: lastError?.detail ?? diagnostics.errorMessage ?? undefined,
    diagnostics,
  }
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
    if (!settings.apiKey.trim()) return 'no-key'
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
    const { text, model } = await callGemini(input, settings, prompt)
    const result = parseFoodScan(text, 'gemini')
    return { ...result, model, description: description?.trim() || undefined }
  },
  async readLabel(input, settings) {
    const { text, model } = await callGemini(input, settings, LABEL_PROMPT)
    return { ...parseLabelScan(text), model }
  },
}
