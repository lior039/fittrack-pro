import type { AiSettings } from '../../db/types'

export type Confidence = 'low' | 'medium' | 'high'

export interface ScannedFoodItem {
  /** Hebrew label, as returned or translated by the provider. */
  name: string
  nameEn: string
  /** Portion estimate in grams. Always shown as an estimate in the UI. */
  estimatedGrams: number | null
  /** Lower/upper bound of the visual portion estimate, when the model gives one. */
  gramsLow?: number | null
  gramsHigh?: number | null
  /** Oils, sauces or dressings the model suspects are present but not visible. */
  hiddenIngredients?: string[]
  kcal: number | null
  protein: number | null
  carbs: number | null
  fat: number | null
  confidence: Confidence
  notes: string
}

export interface ScanResult {
  provider: string
  /** Model that actually answered, so the UI can store a working one. */
  model?: string
  /** True when every value is a model estimate rather than a label reading. */
  estimated: boolean
  items: ScannedFoodItem[]
  warnings: string[]
  /** One sentence describing the whole plate, when the model provides it. */
  mealSummary?: string
  /** The user's own description, echoed back for the confirmation screen. */
  description?: string
}

export interface ScannedLabel {
  name: string
  barcode: string | null
  /** Values per 100 g when the label states them that way. */
  basis: 'per100' | 'perServing'
  servingGrams: number | null
  kcal: number | null
  protein: number | null
  carbs: number | null
  fat: number | null
  fiber: number | null
  sugar: number | null
  sodium: number | null
  /** Model that actually answered, so the UI can store a working one. */
  model?: string
}

export type ScanErrorCode =
  | 'no-provider'
  | 'no-consent'
  | 'no-key'
  | 'network'
  | 'timeout'
  | 'bad-request'
  | 'auth'
  | 'forbidden'
  | 'model-not-found'
  | 'rate-limit'
  | 'server'
  | 'blocked'
  | 'invalid-response'
  | 'unsupported-image'

/**
 * Safe, key-free and image-free facts about a failed call. Enough to diagnose a
 * provider problem without exposing the API key or the user's photos.
 */
export interface ScanDiagnostics {
  endpoint: string
  model: string
  status: number | null
  durationMs: number
  requestBytes: number
  responseBytes: number
  errorStatus: string | null
  errorMessage: string | null
  online: boolean
  at: string
}

export interface ScanErrorOptions {
  status?: number | null
  model?: string
  /** Short, sanitized description of the provider failure (no key, no image). */
  detail?: string
  diagnostics?: ScanDiagnostics
}

export class ScanError extends Error {
  code: ScanErrorCode
  status: number | null
  model?: string
  detail?: string
  diagnostics?: ScanDiagnostics

  constructor(code: ScanErrorCode, message?: string, options: ScanErrorOptions = {}) {
    super(message ?? code)
    this.name = 'ScanError'
    this.code = code
    this.detail = message
    this.status = options.status ?? null
    this.model = options.model
    this.diagnostics = options.diagnostics
  }
}

export interface ScanInput {
  /** Data URL after canvas re-encoding, so EXIF/GPS is gone. */
  dataUrl: string
  mimeType: string
}

export interface VisionProvider {
  id: string
  label: string
  /** Returns null when the provider has everything it needs. */
  missingRequirement(settings: AiSettings): ScanErrorCode | null
  analyzeFood(
    input: ScanInput,
    settings: AiSettings,
    language: 'he' | 'en',
    description?: string,
  ): Promise<ScanResult>
  readLabel(input: ScanInput, settings: AiSettings): Promise<ScannedLabel>
}

export const MAX_IMAGE_EDGE = 1024
export const JPEG_QUALITY = 0.82

export function clampConfidence(value: unknown): Confidence {
  return value === 'high' || value === 'low' ? value : 'medium'
}

/** Parses a number from model output or a label string, keeping null for unknown. */
export function parseNutrientValue(value: unknown): number | null {
  if (value === null || value === undefined) return null
  if (typeof value === 'number') return Number.isFinite(value) ? Math.max(0, value) : null
  if (typeof value !== 'string') return null
  const match = value.replace(',', '.').match(/-?\d+(?:\.\d+)?/)
  if (!match) return null
  const parsed = Number(match[0])
  return Number.isFinite(parsed) ? Math.max(0, parsed) : null
}

/** Extracts the first JSON object/array from a possibly chatty model reply. */
export function extractJson(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim()
  try {
    return JSON.parse(trimmed)
  } catch {
    const start = trimmed.search(/[[{]/)
    if (start === -1) return null
    const open = trimmed[start]
    const close = open === '{' ? '}' : ']'
    let depth = 0
    for (let index = start; index < trimmed.length; index += 1) {
      if (trimmed[index] === open) depth += 1
      else if (trimmed[index] === close) {
        depth -= 1
        if (depth === 0) {
          try {
            return JSON.parse(trimmed.slice(start, index + 1))
          } catch {
            return null
          }
        }
      }
    }
    return null
  }
}

export function emptyScanResult(provider: string, warnings: string[] = []): ScanResult {
  return { provider, estimated: true, items: [], warnings }
}
