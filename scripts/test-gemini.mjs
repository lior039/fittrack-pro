#!/usr/bin/env node
// Secure local Gemini check: reads the key from the environment (never argv,
// never a committed file) and prints only safe, key-free diagnostics.
//
//   GEMINI_API_KEY=... node scripts/test-gemini.mjs [model]
//
// On Windows PowerShell, set it for the session only:
//   $env:GEMINI_API_KEY = Read-Host -MaskInput "Gemini key"
//   node scripts/test-gemini.mjs

const key = (process.env.GEMINI_API_KEY ?? '').trim()
const preferred = process.argv[2] ?? 'gemini-3.8-flash'
const BASE = 'https://generativelanguage.googleapis.com/v1beta'
const TINY_PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg=='

if (!key) {
  console.error('GEMINI_API_KEY is not set. Export it for this shell only and retry.')
  process.exit(1)
}

const mask = (value) => (value ? `***${value.slice(-4)}` : '—')
const clean = (text) => (text ?? '').split(key).join('[redacted]').replace(/key=[^&\s]+/gi, 'key=[redacted]').slice(0, 300)

async function call(url, init) {
  const started = Date.now()
  const response = await fetch(url, init)
  const raw = await response.text()
  let body = null
  try {
    body = raw ? JSON.parse(raw) : null
  } catch {
    body = null
  }
  return { status: response.status, body, raw, ms: Date.now() - started }
}

console.log(`key: ${mask(key)} · model: ${preferred}`)

const list = await call(`${BASE}/models?pageSize=200`, { headers: { 'x-goog-api-key': key } })
console.log(`ListModels → HTTP ${list.status} (${list.ms} ms)`)
if (list.status !== 200) {
  console.log(`  error: ${clean(list.body?.error?.message ?? list.raw)}`)
  process.exit(1)
}

const usable = (list.body?.models ?? [])
  .map((entry) => ({ id: entry.name.replace(/^models\//, ''), methods: entry.supportedGenerationMethods ?? [] }))
  .filter((entry) => entry.methods.includes('generateContent'))
  .filter((entry) => !/embedding|tts|live|transcribe|image|omni|decision|robotics|computer|learnlm|gemma/.test(entry.id))
  .map((entry) => entry.id)
console.log(`  generateContent models (${usable.length}): ${usable.slice(0, 12).join(', ')}`)

const candidates = [preferred, ...usable.slice(0, 3)].filter((value, index, all) => all.indexOf(value) === index)
let ok = false
for (const model of candidates) {
  const test = await call(`${BASE}/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [
            { text: 'Connection test. Reply only with JSON {"ok":true}.' },
            { inlineData: { mimeType: 'image/png', data: TINY_PNG } },
          ],
        },
      ],
      generationConfig: { temperature: 0, responseMimeType: 'application/json', maxOutputTokens: 64 },
    }),
  })
  const text = test.body?.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('') ?? ''
  console.log(`generateContent(${model}) → HTTP ${test.status} (${test.ms} ms)${text ? ` · ${clean(text)}` : ''}`)
  if (test.status !== 200) {
    console.log(`  error: ${clean(test.body?.error?.message ?? test.raw)}`)
    continue
  }
  ok = true
  console.log(`✓ multmodal request works with ${model}`)
  break
}

process.exit(ok ? 0 : 1)
