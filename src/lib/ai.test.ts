import { describe, expect, it } from 'vitest'
import {
  ScanError,
  activeProvider,
  extractJson,
  parseFoodScan,
  parseLabelScan,
  parseNutrientValue,
  scanFoodPhoto,
  scanNutritionLabel,
} from './ai'
import { normalizeSettings } from '../db/defaults'

const settings = normalizeSettings(undefined)

describe('model output parsing', () => {
  it('extracts JSON from fenced model replies', () => {
    expect(extractJson('```json\n{"items":[]}\n```')).toEqual({ items: [] })
    expect(extractJson('Here you go: {"items":[]} thanks')).toEqual({ items: [] })
    expect(extractJson('no json here')).toBeNull()
  })

  it('parses multi-food results and keeps unknown values null', () => {
    const result = parseFoodScan(
      JSON.stringify({
        items: [
          {
            name: 'עוף בגריל',
            nameEn: 'Grilled chicken',
            estimatedGrams: 180,
            kcal: 300,
            protein: 52,
            carbs: null,
            fat: 8,
            confidence: 'high',
            notes: 'visible fillet',
          },
          {
            name: 'אורז',
            nameEn: 'Rice',
            estimatedGrams: null,
            kcal: null,
            confidence: 'weird',
          },
        ],
      }),
      'test',
    )
    expect(result.items).toHaveLength(2)
    expect(result.items[0]?.estimatedGrams).toBe(180)
    expect(result.items[0]?.confidence).toBe('high')
    expect(result.items[1]?.confidence).toBe('medium')
    expect(result.items[1]?.estimatedGrams).toBeNull()
    expect(result.warnings).toContain('incomplete-values')
    expect(result.estimated).toBe(true)
  })

  it('reports an empty detection instead of inventing food', () => {
    const result = parseFoodScan('{"items":[]}', 'test')
    expect(result.items).toEqual([])
    expect(result.warnings).toContain('no-food-detected')
  })

  it('rejects unreadable replies', () => {
    expect(() => parseFoodScan('nothing useful', 'test')).toThrow(ScanError)
    expect(() => parseLabelScan('{"protein": 10}')).toThrow(ScanError)
  })

  it('parses a nutrition label with a per-serving basis', () => {
    const label = parseLabelScan(
      JSON.stringify({
        name: 'קוטג׳ 5%',
        barcode: '7290 0012 3456 7',
        basis: 'perServing',
        servingGrams: 200,
        kcal: 196,
        protein: 22,
        carbs: 6.8,
        fat: 8.6,
        fiber: '0 g',
        sugar: null,
        sodium: 728,
      }),
    )
    expect(label.name).toBe('קוטג׳ 5%')
    expect(label.barcode).toBe('7290001234567')
    expect(label.basis).toBe('perServing')
    expect(label.servingGrams).toBe(200)
    expect(label.fiber).toBe(0)
    expect(label.sugar).toBeNull()
  })

  it('reads numeric values written with units or commas', () => {
    expect(parseNutrientValue('12,5 g')).toBe(12.5)
    expect(parseNutrientValue('≈ 300 kcal')).toBe(300)
    expect(parseNutrientValue('-3')).toBe(0)
    expect(parseNutrientValue('n/a')).toBeNull()
    expect(parseNutrientValue(undefined)).toBeNull()
  })
})

describe('provider guard rails', () => {
  it('uses manual mode by default and calls no provider', async () => {
    expect(settings.ai.provider).toBe('manual')
    expect(activeProvider(settings.ai)).toBeNull()
    await expect(
      scanFoodPhoto({ dataUrl: 'data:image/jpeg;base64,AA', mimeType: 'image/jpeg' }, settings.ai, 'he'),
    ).rejects.toMatchObject({ code: 'no-provider' })
  })

  it('refuses to scan without explicit consent', async () => {
    const noConsent = normalizeSettings({
      ai: { provider: 'gemini', consent: false, apiKey: 'key', model: 'gemini-2.0-flash' },
    })
    await expect(
      scanFoodPhoto({ dataUrl: 'data:image/jpeg;base64,AA', mimeType: 'image/jpeg' }, noConsent.ai, 'he'),
    ).rejects.toMatchObject({ code: 'no-consent' })
  })

  it('refuses to scan without a key', async () => {
    const noKey = normalizeSettings({
      ai: { provider: 'gemini', consent: true, apiKey: '   ', model: 'gemini-2.0-flash' },
    })
    await expect(
      scanNutritionLabel({ dataUrl: 'data:image/jpeg;base64,AA', mimeType: 'image/jpeg' }, noKey.ai),
    ).rejects.toMatchObject({ code: 'no-key' })
  })

  it('normalizes stored ai settings safely', () => {
    const normalized = normalizeSettings({
      ai: { provider: 'gemini', consent: true, apiKey: 'abc', model: '' },
    })
    expect(normalized.ai.provider).toBe('gemini')
    expect(normalized.ai.consent).toBe(true)
    expect(normalized.ai.apiKey).toBe('abc')
    expect(normalized.ai.model.length).toBeGreaterThan(0)
  })
})
