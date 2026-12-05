import { describe, expect, it } from 'vitest'
import { lookupBarcode, normalizeBarcode, parseOffProduct } from './openfoodfacts'

const payload = {
  status: 1,
  product: {
    code: '7290000000001',
    product_name: 'חומוס מוכן',
    product_name_en: 'Prepared hummus',
    brands: 'Brand A, Brand B',
    serving_quantity: '50',
    nutriments: {
      'energy-kcal_100g': 166,
      proteins_100g: 7.9,
      carbohydrates_100g: 14.3,
      fat_100g: 9.6,
      fiber_100g: 6,
      sugars_100g: 0.3,
      sodium_100g: 0.379,
    },
  },
}

describe('barcode lookup', () => {
  it('accepts only 8–14 digit codes', () => {
    expect(normalizeBarcode('729 0000-000001')).toBe('7290000000001')
    expect(normalizeBarcode('1234567')).toBeNull()
    expect(normalizeBarcode('123456789012345')).toBeNull()
  })

  it('parses a full product and converts sodium to mg', () => {
    const product = parseOffProduct(payload, '7290000000001')
    expect(product?.name).toBe('חומוס מוכן')
    expect(product?.brand).toBe('Brand A')
    expect(product?.per100.kcal).toBe(166)
    expect(product?.per100.sodium).toBe(380)
    expect(product?.servingGrams).toBe(50)
    expect(product?.source).toContain('Open Food Facts')
  })

  it('converts kJ energy when kcal is absent', () => {
    const product = parseOffProduct({
      status: 1,
      product: { code: '7290000000002', product_name: 'X', nutriments: { energy_100g: 418.4 } },
    })
    expect(product?.per100.kcal).toBe(100)
  })

  it('rejects missing products, wrong codes and value-less entries', () => {
    expect(parseOffProduct({ status: 0 })).toBeNull()
    expect(parseOffProduct({ status: 1, product: { code: '11111111', product_name: 'X' } })).toBeNull()
    expect(parseOffProduct(payload, '7290000000099')).toBeNull()
    expect(
      parseOffProduct({ status: 1, product: { code: '7290000000003', product_name: 'Y', nutriments: {} } }),
    ).toBeNull()
  })

  it('returns a typed error instead of throwing on network failure', async () => {
    const failing = (async () => {
      throw new Error('offline')
    }) as unknown as typeof fetch
    await expect(lookupBarcode('7290000000001', failing)).resolves.toEqual({
      status: 'error',
      message: 'offline',
    })
    await expect(lookupBarcode('12', failing)).resolves.toEqual({ status: 'invalid' })
  })

  it('reads a successful response through the injected fetch', async () => {
    const fake = (async () =>
      new Response(JSON.stringify(payload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as unknown as typeof fetch
    const result = await lookupBarcode('7290000000001', fake)
    expect(result.status).toBe('found')
  })
})
