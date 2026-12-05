export interface IntervalConfig {
  rounds: number
  roundSec: number
  restSec: number
  /** Countdown before the first round. */
  prepSec: number
  /** Final-seconds warning inside each round. 0 disables it. */
  warningSec: number
}

export type IntervalPhase = 'prep' | 'round' | 'rest' | 'done'

export interface IntervalSnapshot {
  phase: IntervalPhase
  /** 1-based current round. For `prep` this is round 1. */
  round: number
  /** Seconds left in the current phase. */
  remainingSec: number
  totalRemainingSec: number
  roundElapsedSec: number
  completedRounds: number
  isWarning: boolean
  phaseDurationSec: number
}

export const INTERVAL_LIMITS = {
  rounds: { min: 1, max: 60 },
  roundSec: { min: 5, max: 3600 },
  restSec: { min: 0, max: 1800 },
  prepSec: { min: 0, max: 120 },
  warningSec: { min: 0, max: 30 },
}

export const BOXING_PRESETS: {
  preset: string
  config: IntervalConfig
}[] = [
  { preset: 'classic12', config: { rounds: 12, roundSec: 180, restSec: 60, prepSec: 10, warningSec: 10 } },
  { preset: 'heavybag8', config: { rounds: 8, roundSec: 180, restSec: 60, prepSec: 10, warningSec: 10 } },
  { preset: 'shadow6', config: { rounds: 6, roundSec: 180, restSec: 45, prepSec: 10, warningSec: 10 } },
  { preset: 'conditioning20', config: { rounds: 20, roundSec: 60, restSec: 30, prepSec: 10, warningSec: 5 } },
  { preset: 'hiit10', config: { rounds: 10, roundSec: 40, restSec: 20, prepSec: 10, warningSec: 5 } },
]

export function normalizeIntervalConfig(input: Partial<IntervalConfig>): IntervalConfig {
  const clamp = (value: unknown, min: number, max: number, fallback: number) => {
    const parsed = Number(value)
    if (!Number.isFinite(parsed)) return fallback
    return Math.min(max, Math.max(min, Math.round(parsed)))
  }
  return {
    rounds: clamp(input.rounds, INTERVAL_LIMITS.rounds.min, INTERVAL_LIMITS.rounds.max, 12),
    roundSec: clamp(input.roundSec, INTERVAL_LIMITS.roundSec.min, INTERVAL_LIMITS.roundSec.max, 180),
    restSec: clamp(input.restSec, INTERVAL_LIMITS.restSec.min, INTERVAL_LIMITS.restSec.max, 60),
    prepSec: clamp(input.prepSec, INTERVAL_LIMITS.prepSec.min, INTERVAL_LIMITS.prepSec.max, 10),
    warningSec: clamp(
      input.warningSec,
      INTERVAL_LIMITS.warningSec.min,
      INTERVAL_LIMITS.warningSec.max,
      10,
    ),
  }
}

export function totalIntervalSeconds(config: IntervalConfig): number {
  return config.prepSec + config.rounds * config.roundSec + (config.rounds - 1) * config.restSec
}

function cycleLength(config: IntervalConfig, round: number): number {
  return config.roundSec + (round < config.rounds ? config.restSec : 0)
}

/**
 * Timestamp-based snapshot: callers pass elapsed wall-clock milliseconds, so
 * drift and throttled intervals cannot desynchronise the timer.
 */
export function intervalSnapshot(config: IntervalConfig, elapsedMs: number): IntervalSnapshot {
  const elapsed = Math.max(0, elapsedMs) / 1000
  const total = totalIntervalSeconds(config)

  if (elapsed < config.prepSec) {
    return {
      phase: 'prep',
      round: 1,
      remainingSec: Math.ceil(config.prepSec - elapsed),
      totalRemainingSec: Math.ceil(total - elapsed),
      roundElapsedSec: 0,
      completedRounds: 0,
      isWarning: false,
      phaseDurationSec: config.prepSec,
    }
  }

  let cursor = elapsed - config.prepSec
  for (let round = 1; round <= config.rounds; round += 1) {
    const cycle = cycleLength(config, round)
    if (cursor < cycle) {
      const inRound = cursor < config.roundSec
      const remaining = inRound ? config.roundSec - cursor : cycle - cursor
      const warning =
        inRound && config.warningSec > 0 && remaining <= config.warningSec && remaining > 0
      return {
        phase: inRound ? 'round' : 'rest',
        round,
        remainingSec: Math.max(0, Math.ceil(remaining)),
        totalRemainingSec: Math.max(0, Math.ceil(total - elapsed)),
        roundElapsedSec: Math.min(config.roundSec, Math.floor(cursor)),
        completedRounds: inRound ? round - 1 : round,
        isWarning: warning,
        phaseDurationSec: inRound ? config.roundSec : config.restSec,
      }
    }
    cursor -= cycle
  }

  return {
    phase: 'done',
    round: config.rounds,
    remainingSec: 0,
    totalRemainingSec: 0,
    roundElapsedSec: config.roundSec,
    completedRounds: config.rounds,
    isWarning: false,
    phaseDurationSec: 0,
  }
}

export function nextRestSeconds(defaultSeconds: number): number {
  const parsed = Number(defaultSeconds)
  if (!Number.isFinite(parsed) || parsed <= 0) return 0
  return Math.min(1800, Math.round(parsed))
}

/** A rest countdown is driven by an absolute end timestamp. */
export function restRemaining(endAtMs: number, nowMs = Date.now()): number {
  return Math.max(0, Math.ceil((endAtMs - nowMs) / 1000))
}

/** Elapsed active milliseconds for a workout that can be paused. */
export function activeElapsedMs(
  startedAtMs: number,
  nowMs: number,
  pausedAtMs: number | null,
  pausedTotalMs: number,
): number {
  const end = pausedAtMs ?? nowMs
  return Math.max(0, end - startedAtMs - pausedTotalMs)
}

/** Auto rest timer used by the workout logger (not the boxing interval timer). */
export function autoRestSeconds(setType: string, base = 90): number {
  if (setType === 'warmup') return Math.round(base * 0.6)
  if (setType === 'drop') return Math.round(base * 0.5)
  if (setType === 'failure') return Math.round(base * 1.2)
  return base
}

/** Simple beep without asset files, safe to call after a user gesture. */
export function playBell(kind: 'round' | 'rest' | 'finish' = 'round'): void {
  try {
    const AudioContextCtor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioContextCtor) return
    const context = new AudioContextCtor()
    const tone = (frequency: number, start: number, duration: number, gainValue: number) => {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.type = 'sine'
      oscillator.frequency.value = frequency
      gain.gain.setValueAtTime(0.0001, context.currentTime + start)
      gain.gain.exponentialRampToValueAtTime(gainValue, context.currentTime + start + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + start + duration)
      oscillator.connect(gain).connect(context.destination)
      oscillator.start(context.currentTime + start)
      oscillator.stop(context.currentTime + start + duration + 0.02)
    }
    if (kind === 'round') {
      tone(880, 0, 0.35, 0.25)
      tone(1320, 0.18, 0.4, 0.2)
    } else if (kind === 'rest') {
      tone(520, 0, 0.5, 0.2)
    } else {
      tone(660, 0, 0.2, 0.22)
      tone(880, 0.22, 0.2, 0.22)
      tone(1100, 0.44, 0.5, 0.22)
    }
    window.setTimeout(() => void context.close(), 1200)
  } catch {
    // Audio is best-effort; some browsers block it without a gesture.
  }
}

export function vibrate(pattern: number | number[]): void {
  try {
    navigator.vibrate?.(pattern)
  } catch {
    // Vibration is optional.
  }
}
