import type { Nutrients } from '../db/types'

/**
 * Open Food Facts public API. Data is ODbL-licensed and user-contributed, so
 * products are imported as unverified with the source shown in the UI.
 */
export const OFF_SOURCE = 'Open Food Facts (ODbL, user-contributed)'
const ENDPOINT = 'https://world.openfoodfacts.org/api/v2/product'
const FIELDS = [
  'code',
  'product_name',
  'product_name_en',
  'brands',
  'serving_quantity',
  'nutriments',
].join(',')

export interface BarcodeProduct {
  barcode: string
  name: string
  nameEn: string
  brand: string
  per100: Nutrients
  servingGrams: number | null
  source: string
}

export type BarcodeResult =
  | { status: 'found'; product: BarcodeProduct }
  | { status: 'not-found' }
  | { status: 'invalid' }
  | { status: 'error'; message: string }

/** EAN-8 through GTIN-14 digits only; anything else is rejected locally. */
export function normalizeBarcode(input: string): string | null {
  const digits = input.replace(/\D/g, '')
  if (digits.length < 8 || digits.length > 14) return null
  return digits
}

const asNumber = (value: unknown): number | null => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'string') {
    const parsed = Number(value.replace(',', '.'))
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

const nonNegative = (value: unknown): number | null => {
  const parsed = asNumber(value)
  if (parsed === null) return null
  return Math.max(0, Math.round(parsed * 100) / 100)
}

/** Parses the v2 product payload. Returns null when it has no usable values. */
export function parseOffProduct(payload: unknown, expectedBarcode?: string): BarcodeProduct | null {
  if (!payload || typeof payload !== 'object') return null
  const root = payload as Record<string, unknown>
  if (root.status !== undefined && Number(root.status) !== 1) return null
  const product = root.product
  if (!product || typeof product !== 'object') return null
  const record = product as Record<string, unknown>

  const code = typeof record.code === 'string' ? record.code.replace(/\D/g, '') : ''
  const barcode = normalizeBarcode(code || expectedBarcode || '')
  if (!barcode) return null
  if (expectedBarcode && barcode !== expectedBarcode) return null

  const name = typeof record.product_name === 'string' ? record.product_name.trim() : ''
  const nameEn =
    typeof record.product_name_en === 'string' && record.product_name_en.trim()
      ? record.product_name_en.trim()
      : name
  if (!name && !nameEn) return null

  const nutriments = (record.nutriments ?? {}) as Record<string, unknown>
  const energyKcal = nonNegative(nutriments['energy-kcal_100g'])
  const energyKj = nonNegative(nutriments.energy_100g)
  const kcal = energyKcal ?? (energyKj === null ? null : Math.round(energyKj / 4.184))
  const sodiumGrams = nonNegative(nutriments.sodium_100g)
  const sodium =
    sodiumGrams !== null
      ? Math.round(sodiumGrams * 1000)
      : nonNegative(nutriments.salt_100g) === null
        ? null
        : Math.round(((nonNegative(nutriments.salt_100g) as number) / 2.5) * 1000)

  const per100: Nutrients = {
    kcal,
    protein: nonNegative(nutriments.proteins_100g),
    carbs: nonNegative(nutriments.carbohydrates_100g),
    fat: nonNegative(nutriments.fat_100g),
    fiber: nonNegative(nutriments.fiber_100g),
    sugar: nonNegative(nutriments.sugars_100g),
    sodium,
  }

  const hasAny = Object.values(per100).some((value) => value !== null)
  if (!hasAny) return null

  const serving = nonNegative(record.serving_quantity)
  return {
    barcode,
    name: name || nameEn,
    nameEn,
    brand: typeof record.brands === 'string' ? record.brands.split(',')[0]?.trim() ?? '' : '',
    per100,
    servingGrams: serving && serving > 0 ? serving : null,
    source: OFF_SOURCE,
  }
}

export async function lookupBarcode(
  input: string,
  fetchImpl: typeof fetch = fetch,
): Promise<BarcodeResult> {
  const barcode = normalizeBarcode(input)
  if (!barcode) return { status: 'invalid' }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 12_000)
  try {
    const response = await fetchImpl(`${ENDPOINT}/${barcode}.json?fields=${FIELDS}`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
    if (response.status === 404) return { status: 'not-found' }
    if (!response.ok) return { status: 'error', message: `HTTP ${response.status}` }
    const payload: unknown = await response.json()
    const product = parseOffProduct(payload, barcode)
    return product ? { status: 'found', product } : { status: 'not-found' }
  } catch (cause) {
    return { status: 'error', message: cause instanceof Error ? cause.message : 'network' }
  } finally {
    clearTimeout(timer)
  }
}
