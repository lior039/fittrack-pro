import { describe, expect, it } from 'vitest'
import { parseFoodScan, parseLabelScan } from './gemini'
import { ScanError } from './types'

describe('extended scan parsing', () => {
  it('keeps portion ranges and hidden ingredients', () => {
    const result = parseFoodScan(
      JSON.stringify({
        mealSummary: 'שניצל עם אורז וסלט',
        items: [
          {
            name: 'שניצל עוף',
            nameEn: 'Chicken schnitzel',
            estimatedGrams: 150,
            gramsLow: 120,
            gramsHigh: 190,
            kcal: 380,
            protein: 30,
            carbs: 20,
            fat: 18,
            hiddenIngredients: ['שמן טיגון'],
            confidence: 'medium',
            notes: 'פרוסה מטוגנת',
          },
        ],
      }),
      'gemini',
    )
    const item = result.items[0]!
    expect(item.gramsLow).toBe(120)
    expect(item.gramsHigh).toBe(190)
    expect(item.hiddenIngredients).toEqual(['שמן טיגון'])
    expect(result.mealSummary).toBe('שניצל עם אורז וסלט')
    expect(result.warnings).toContain('hidden-ingredients')
  })

  it('does not invent hidden ingredients or ranges', () => {
    const result = parseFoodScan(
      JSON.stringify({ items: [{ name: 'תפוח', estimatedGrams: 180, kcal: 95 }] }),
      'gemini',
    )
    expect(result.items[0]?.hiddenIngredients).toEqual([])
    expect(result.items[0]?.gramsLow).toBeNull()
    expect(result.mealSummary).toBe('')
  })

  it('still rejects unparseable output', () => {
    expect(() => parseFoodScan('not json at all', 'gemini')).toThrow(ScanError)
    expect(() => parseLabelScan('{"barcode":"123"}')).toThrow(ScanError)
  })
})
