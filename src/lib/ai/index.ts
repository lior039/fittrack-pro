import type { AiProviderId } from '../../db/types'
import { geminiProvider } from './gemini'
import {
  ScanError,
  type ScanInput,
  type ScanResult,
  type ScannedLabel,
  type VisionProvider,
} from './types'

export * from './types'
export { prepareImage } from './image'
export { parseFoodScan, parseLabelScan, geminiProvider, DEFAULT_GEMINI_MODEL } from './gemini'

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
  return provider.analyzeFood(image, settings, language, description)
}

export async function scanNutritionLabel(
  image: ScanInput,
  settings: AiSettingsLike,
): Promise<ScannedLabel> {
  const provider = activeProvider(settings)
  if (!provider) throw new ScanError('no-provider')
  const missing = provider.missingRequirement(settings)
  if (missing) throw new ScanError(missing)
  return provider.readLabel(image, settings)
}
