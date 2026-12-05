import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_GEMINI_MODEL,
  GEMINI_API_BASE,
  normalizeModelId,
  pickModel,
  sanitizeProviderMessage,
  testGeminiConnection,
} from './gemini'
import { scanFoodPhoto, scanNutritionLabel } from './index'
import { normalizeSettings } from '../../db/defaults'
import type { AiSettingsLike } from './index'
import type { ScanInput } from './types'

const KEY = 'AIzaSyTESTKEY_do_not_leak_123456789'
const settings: AiSettingsLike = {
  provider: 'gemini',
  consent: true,
  apiKey: KEY,
  model: DEFAULT_GEMINI_MODEL,
}
const image: ScanInput = { dataUrl: 'data:image/jpeg;base64,QUJD', mimeType: 'image/jpeg' }

const foodPayload = {
  candidates: [
    {
      content: {
        parts: [
          {
            text: JSON.stringify({
              mealSummary: 'חומוס עם פיתה',
              items: [{ name: 'חומוס', nameEn: 'Hummus', estimatedGrams: 150, kcal: 250, confidence: 'high' }],
            }),
          },
        ],
      },
      finishReason: 'STOP',
    },
  ],
}

const labelPayload = {
  candidates: [
    {
      content: {
        parts: [
          {
            text: JSON.stringify({
              name: 'קוטג׳ 5%',
              basis: 'per100',
              kcal: 98,
              protein: 11,
              carbs: 3.4,
              fat: 4.3,
            }),
          },
        ],
      },
    },
  ],
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function modelsResponse(ids: string[]) {
  return jsonResponse({
    models: ids.map((id) => ({
      name: `models/${id}`,
      displayName: id,
      supportedGenerationMethods: ['generateContent'],
    })),
  })
}

function fetchMock(handler: (url: string, init: RequestInit) => Promise<Response>) {
  const mock = vi.fn((url: string | URL, init?: RequestInit) =>
    handler(String(url), init ?? {}),
  )
  vi.stubGlobal('fetch', mock)
  return mock
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('request shape', () => {
  it('sends the key in a header, never in the URL', async () => {
    const mock = fetchMock(async () => jsonResponse(foodPayload))
    await scanFoodPhoto(image, settings, 'he')

    const [url, init] = mock.mock.calls[0]!
    expect(String(url)).toBe(`${GEMINI_API_BASE}/models/${DEFAULT_GEMINI_MODEL}:generateContent`)
    expect(String(url)).not.toContain(KEY)
    expect(String(url)).not.toContain('key=')
    expect((init!.headers as Record<string, string>)['x-goog-api-key']).toBe(KEY)
  })

  it('sends inline JPEG data without the data-url prefix and asks for JSON', async () => {
    const mock = fetchMock(async () => jsonResponse(foodPayload))
    await scanFoodPhoto(image, settings, 'he')

    const body = JSON.parse(String(mock.mock.calls[0]![1]!.body))
    const parts = body.contents[0].parts
    expect(parts[0].text).toContain('nutrition assistant')
    expect(parts[1].inlineData).toEqual({ mimeType: 'image/jpeg', data: 'QUJD' })
    expect(body.generationConfig.responseMimeType).toBe('application/json')
    expect(body.generationConfig.temperature).toBeCloseTo(0.2)
  })

  it('parses a food photo and a nutrition label from the live path', async () => {
    fetchMock(async (url) =>
      url.endsWith(':generateContent') ? jsonResponse(foodPayload) : modelsResponse([]),
    )
    const result = await scanFoodPhoto(image, settings, 'he')
    expect(result.items[0]?.name).toBe('חומוס')
    expect(result.model).toBe(DEFAULT_GEMINI_MODEL)

    fetchMock(async () => jsonResponse(labelPayload))
    const label = await scanNutritionLabel(image, settings)
    expect(label.name).toBe('קוטג׳ 5%')
    expect(label.kcal).toBe(98)
  })
})

describe('error mapping', () => {
  const cases: [number, string, string][] = [
    [400, 'bad-request', 'INVALID_ARGUMENT'],
    [401, 'auth', 'UNAUTHENTICATED'],
    [403, 'forbidden', 'PERMISSION_DENIED'],
    [404, 'model-not-found', 'NOT_FOUND'],
    [429, 'rate-limit', 'RESOURCE_EXHAUSTED'],
    [500, 'server', 'INTERNAL'],
    [503, 'server', 'UNAVAILABLE'],
  ]

  for (const [status, code, errorStatus] of cases) {
    it(`maps HTTP ${status} to ${code}`, async () => {
      fetchMock(async () => jsonResponse({ error: { code: status, status: errorStatus, message: 'failure' } }, status))
      const error = await scanFoodPhoto(image, settings, 'he').catch((cause) => cause)
      expect(error.code).toBe(code)
      expect(error.status).toBe(status)
      expect(error.diagnostics.status).toBe(status)
    })
  }

  it('treats an invalid key on HTTP 400 as a key problem', async () => {
    fetchMock(async () =>
      jsonResponse(
        {
          error: {
            code: 400,
            status: 'INVALID_ARGUMENT',
            message: 'API key not valid. Please pass a valid API key.',
          },
        },
        400,
      ),
    )
    const error = await scanFoodPhoto(image, settings, 'he').catch((cause) => cause)
    expect(error.code).toBe('no-key')
  })

  it('reports a network failure without leaking the key', async () => {
    fetchMock(async () => {
      throw new TypeError('Failed to fetch')
    })
    const error = await scanFoodPhoto(image, settings, 'he').catch((cause) => cause)
    expect(error.code).toBe('network')
    expect(JSON.stringify(error.diagnostics)).not.toContain(KEY)
  })

  it('aborts a hung request as a timeout', async () => {
    vi.useFakeTimers()
    fetchMock(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
        }),
    )
    const pending = scanFoodPhoto(image, settings, 'he').catch((cause) => cause)
    await vi.advanceTimersByTimeAsync(46_000)
    const error = await pending
    expect(error.code).toBe('timeout')
  })

  it('rejects unreadable bodies and empty candidates', async () => {
    fetchMock(async () => new Response('<html>oops</html>', { status: 200 }))
    const error = await scanFoodPhoto(image, settings, 'he').catch((cause) => cause)
    expect(error.code).toBe('invalid-response')

    fetchMock(async () => jsonResponse({ candidates: [{ content: { parts: [] }, finishReason: 'SAFETY' }] }))
    const second = await scanFoodPhoto(image, settings, 'he').catch((cause) => cause)
    expect(second.code).toBe('invalid-response')
    expect(second.detail).toContain('SAFETY')
  })

  it('reports a safety block as a blocked scan', async () => {
    fetchMock(async () => jsonResponse({ promptFeedback: { blockReason: 'SAFETY' } }))
    const error = await scanFoodPhoto(image, settings, 'he').catch((cause) => cause)
    expect(error.code).toBe('blocked')
  })
})

describe('retired model handling', () => {
  it('migrates model ids Google shut down', () => {
    expect(normalizeModelId('gemini-2.0-flash')).toBe(DEFAULT_GEMINI_MODEL)
    expect(normalizeModelId('models/gemini-2.0-flash-lite')).toBe(DEFAULT_GEMINI_MODEL)
    expect(normalizeModelId('  ')).toBe(DEFAULT_GEMINI_MODEL)
    expect(normalizeModelId('models/gemini-3.8-flash')).toBe('gemini-3.8-flash')
    expect(normalizeModelId('my-custom-model')).toBe('my-custom-model')
  })

  it('migrates a stored retired model while keeping the key and consent', () => {
    const stored = normalizeSettings({
      ai: { provider: 'gemini', consent: true, apiKey: KEY, model: 'gemini-2.0-flash' },
    })
    expect(stored.ai.model).toBe(DEFAULT_GEMINI_MODEL)
    expect(stored.ai.apiKey).toBe(KEY)
    expect(stored.ai.consent).toBe(true)
  })

  it('retries once with a discovered model after a 404', async () => {
    const calls: string[] = []
    fetchMock(async (url) => {
      calls.push(url)
      if (url.includes('/models?pageSize=')) return modelsResponse(['gemini-3.6-flash'])
      if (url.includes('gemini-3.8-flash:generateContent')) {
        return jsonResponse(
          { error: { code: 404, status: 'NOT_FOUND', message: 'models/gemini-3.8-flash is not found' } },
          404,
        )
      }
      return jsonResponse(foodPayload)
    })

    const result = await scanFoodPhoto(image, settings, 'he')
    expect(result.items).toHaveLength(1)
    expect(result.model).toBe('gemini-3.6-flash')
    expect(calls.some((url) => url.includes('gemini-3.6-flash:generateContent'))).toBe(true)
  })

  it('picks a discovered fallback before an unknown newest model', () => {
    expect(pickModel('gemini-3.8-flash', ['gemini-9-experimental', 'gemini-3.8-flash'])).toBe(
      'gemini-3.8-flash',
    )
    expect(pickModel('gemini-3.8-flash', ['gemini-9-experimental', 'gemini-3.5-flash-lite'])).toBe(
      'gemini-3.5-flash-lite',
    )
  })
})

describe('connection test and diagnostics', () => {
  it('lists models and confirms the key with a tiny image', async () => {
    const mock = fetchMock(async (url) =>
      url.includes('/models?pageSize=')
        ? modelsResponse(['gemini-3.8-flash', 'text-embedding-004', 'gemini-3.8-flash-tts'])
        : jsonResponse({ candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] }),
    )

    const result = await testGeminiConnection(KEY, 'gemini-2.0-flash')
    expect(result.ok).toBe(true)
    expect(result.model).toBe('gemini-3.8-flash')
    expect(result.models).toEqual(['gemini-3.8-flash'])
    expect(mock).toHaveBeenCalledTimes(2)

    const listInit = mock.mock.calls[0]![1]!
    expect((listInit.headers as Record<string, string>)['x-goog-api-key']).toBe(KEY)
    expect(String(mock.mock.calls[0]![0])).not.toContain(KEY)

    const body = JSON.parse(String(mock.mock.calls[1]![1]!.body))
    const sent = body.contents[0].parts[1].inlineData
    expect(sent.mimeType).toBe('image/png')
    expect(sent.data.length).toBeLessThan(200)
  })

  it('reports the provider status and a sanitized message when the test fails', async () => {
    fetchMock(async () =>
      jsonResponse(
        {
          error: {
            code: 403,
            status: 'PERMISSION_DENIED',
            message: `API key ${KEY} is restricted`,
          },
        },
        403,
      ),
    )
    const result = await testGeminiConnection(KEY, 'gemini-3.8-flash')
    expect(result.ok).toBe(false)
    expect(result.code).toBe('forbidden')
    expect(result.message).not.toContain(KEY)
    expect(result.diagnostics.errorMessage).not.toContain(KEY)
    expect(result.diagnostics.endpoint).toBe('generativelanguage.googleapis.com')
    expect(result.diagnostics.requestBytes).toBe(0)
  })

  it('scrubs keys and query strings from provider text', () => {
    const text = sanitizeProviderMessage(`bad key ${KEY} at ?key=${KEY}&x=1`, KEY)
    expect(text).not.toContain(KEY)
    expect(text).toContain('[redacted]')
  })
})
