/**
 * Bells are generated, non-musical tones (no asset files). Speech uses a device Hebrew voice
 * only when one is detected; otherwise the UI relies on captions and tones.
 * Speech is never assumed to work offline.
 */

type Ctor = typeof AudioContext

let context: AudioContext | null = null

function audioContext(): AudioContext | null {
  try {
    if (context && context.state !== 'closed') return context
    const C: Ctor | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: Ctor }).webkitAudioContext
    context = C ? new C() : null
    return context
  } catch {
    return null
  }
}

/** Must be called from a user gesture (iOS). Safe to call repeatedly. */
export async function unlockAudio(): Promise<boolean> {
  const ctx = audioContext()
  if (!ctx) return false
  try {
    if (ctx.state === 'suspended') await ctx.resume()
    return ctx.state === 'running'
  } catch {
    return false
  }
}

export type BellKind = 'round' | 'rest' | 'finish' | 'tick' | 'warn'

export function bell(kind: BellKind, volume = 0.8): void {
  const ctx = audioContext()
  if (!ctx || volume <= 0) return
  if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined)
  const tone = (freq: number, at: number, dur: number, peak: number, type: OscillatorType = 'sine') => {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    const t0 = ctx.currentTime + at
    osc.type = type
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0.0001, t0)
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * volume), t0 + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
    osc.connect(gain).connect(ctx.destination)
    osc.start(t0)
    osc.stop(t0 + dur + 0.05)
  }
  if (kind === 'round') {
    // Struck-bell feel: fundamental plus inharmonic partials, three strikes.
    for (const at of [0, 0.32, 0.64]) {
      tone(830, at, 0.9, 0.35)
      tone(1990, at, 0.5, 0.12)
      tone(2710, at, 0.3, 0.06)
    }
  } else if (kind === 'rest') {
    tone(620, 0, 1.1, 0.35)
    tone(1490, 0, 0.6, 0.1)
  } else if (kind === 'finish') {
    for (const at of [0, 0.25, 0.5, 0.75, 1.0]) tone(830, at, 0.7, 0.3)
  } else if (kind === 'warn') {
    tone(990, 0, 0.12, 0.25, 'triangle')
    tone(990, 0.2, 0.12, 0.25, 'triangle')
  } else {
    tone(1200, 0, 0.08, 0.2, 'triangle')
  }
}

/* ---------------------------------------------------------------- speech */

export type VoiceStatus = 'unknown' | 'checking' | 'available' | 'unavailable' | 'failed'

let hebrewVoice: SpeechSynthesisVoice | null = null

function synth(): SpeechSynthesis | null {
  return typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null
}

/** Detects a Hebrew voice asynchronously (voices load late in Safari/Chrome). */
export function detectHebrewVoice(timeoutMs = 2500): Promise<SpeechSynthesisVoice | null> {
  const s = synth()
  if (!s) return Promise.resolve(null)
  const find = () => {
    const voices = s.getVoices()
    return (
      voices.find((v) => v.lang?.toLowerCase().startsWith('he') && v.localService) ??
      voices.find((v) => v.lang?.toLowerCase().startsWith('he')) ??
      voices.find((v) => v.lang?.toLowerCase().startsWith('iw')) ??
      null
    )
  }
  const now = find()
  if (now) {
    hebrewVoice = now
    return Promise.resolve(now)
  }
  return new Promise((resolve) => {
    const done = () => {
      s.removeEventListener?.('voiceschanged', onChange)
      hebrewVoice = find()
      resolve(hebrewVoice)
    }
    const onChange = () => {
      if (find()) done()
    }
    s.addEventListener?.('voiceschanged', onChange)
    window.setTimeout(done, timeoutMs)
  })
}

/** Pronunciation lexicon: display text → text the speech engine reads well. */
// shortcut: only normalises punctuation; per-word pronunciation fixes need a real Hebrew voice to verify.
const LEXICON: [RegExp, string][] = [
  [/׳/g, "'"],
  [/״/g, '"'],
  [/·/g, ','],
  [/\s*\|\s*/g, ', '],
]

export function toSpeech(text: string): string {
  return LEXICON.reduce((acc, [pattern, replacement]) => acc.replace(pattern, replacement), text)
}

export function cancelSpeech(): void {
  try {
    synth()?.cancel()
  } catch {
    // ignore
  }
}

/**
 * Speaks one short instruction, cancelling anything queued (no overlapping commands).
 * Resolves true when speech actually started, false on failure/unavailable.
 */
export function speak(text: string, options: { volume: number; rate: number }): Promise<boolean> {
  const s = synth()
  if (!s || !hebrewVoice || options.volume <= 0) return Promise.resolve(false)
  return new Promise((resolve) => {
    let settled = false
    const settle = (value: boolean) => {
      if (!settled) {
        settled = true
        resolve(value)
      }
    }
    try {
      s.cancel()
      const u = new SpeechSynthesisUtterance(toSpeech(text))
      u.voice = hebrewVoice
      u.lang = hebrewVoice?.lang || 'he-IL'
      u.volume = options.volume
      u.rate = options.rate
      u.onstart = () => settle(true)
      u.onerror = () => settle(false)
      s.speak(u)
      window.setTimeout(() => settle(false), 2500)
    } catch {
      settle(false)
    }
  })
}

/* ---------------------------------------------------------------- wake lock */

let sentinel: WakeLockSentinel | null = null

export async function acquireWakeLock(): Promise<'granted' | 'unsupported' | 'denied'> {
  try {
    if (!('wakeLock' in navigator) || !window.isSecureContext) return 'unsupported'
    if (sentinel && !sentinel.released) return 'granted'
    sentinel = await navigator.wakeLock.request('screen')
    return 'granted'
  } catch {
    return 'denied'
  }
}

export function releaseWakeLock(): void {
  try {
    void sentinel?.release()
  } catch {
    // ignore
  }
  sentinel = null
}

export function vibrate(pattern: number | number[]): void {
  try {
    navigator.vibrate?.(pattern)
  } catch {
    // optional
  }
}
