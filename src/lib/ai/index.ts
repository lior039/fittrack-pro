import type { AiProviderId } from '../../db/types'
import { geminiProvider, listGeminiModels, normalizeModelId, pickModel } from './gemini'
import {
  ScanError,
  type ScanInput,
  type ScanResult,
  type ScannedLabel,
  type VisionProvider,
} from './types'

export * from './types'
export { prepareImage } from './image'
export {
  parseFoodScan,
  parseLabelScan,
  geminiProvider,
  DEFAULT_GEMINI_MODEL,
  GEMINI_MODEL_FALLBACKS,
  GEMINI_API_BASE,
  normalizeModelId,
  isRetiredModel,
  sanitizeProviderMessage,
  listGeminiModels,
  testGeminiConnection,
  filterChatModels,
  pickModel,
} from './gemini'
export type { GeminiConnectionResult, GeminiModelList } from './gemini'

export interface AiSettingsLike {
  provider: AiProviderId
  consent: boolean
  apiKey: string
  model: string
}

const providers: Record<string, VisionProvider> = {
  gemini: geminiProvider,
}

export function activeProvider(settings: AiSettingsLike): VisionProvider | null {
  if (settings.provider === 'manual') return null
  return providers[settings.provider] ?? null
}

/**
 * When the stored model was shut down by Google the API answers 404. Discover
 * the live catalogue once and retry with a model that exists, instead of
 * failing the user forever on a dead model id.
 */
async function withDiscoveredModel<T>(
  settings: AiSettingsLike,
  run: (next: AiSettingsLike) => Promise<T>,
): Promise<T> {
  try {
    return await run(settings)
  } catch (cause) {
    if (!(cause instanceof ScanError) || cause.code !== 'model-not-found') throw cause
    if (!settings.apiKey.trim()) throw cause
    let discovered: string[]
    try {
      discovered = (await listGeminiModels(settings.apiKey)).models
    } catch {
      throw cause
    }
    const model = pickModel(settings.model, discovered)
    if (!model || model === normalizeModelId(settings.model)) throw cause
    return run({ ...settings, model })
  }
}

/**
 * The only entry point the UI uses. It refuses to call a cloud provider without
 * explicit consent and a key, and never falls back to fabricated results.
 */
export async function scanFoodPhoto(
  image: ScanInput,
  settings: AiSettingsLike,
  language: 'he' | 'en',
  description?: string,
): Promise<ScanResult> {
  const provider = activeProvider(settings)
  if (!provider) throw new ScanError('no-provider')
  const missing = provider.missingRequirement(settings)
  if (missing) throw new ScanError(missing)
  return withDiscoveredModel(settings, (next) => provider.analyzeFood(image, next, language, description))
}

export async function scanNutritionLabel(
  image: ScanInput,
  settings: AiSettingsLike,
): Promise<ScannedLabel> {
  const provider = activeProvider(settings)
  if (!provider) throw new ScanError('no-provider')
  const missing = provider.missingRequirement(settings)
  if (missing) throw new ScanError(missing)
  return withDiscoveredModel(settings, (next) => provider.readLabel(image, next))
}
