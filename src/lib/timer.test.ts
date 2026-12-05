import { describe, expect, it } from 'vitest'
import {
  activeElapsedMs,
  autoRestSeconds,
  intervalSnapshot,
  normalizeIntervalConfig,
  restRemaining,
  totalIntervalSeconds,
} from './timer'

const config = { rounds: 3, roundSec: 60, restSec: 30, prepSec: 10, warningSec: 5 }

describe('interval timer', () => {
  it('computes total duration from prep, rounds and rests', () => {
    expect(totalIntervalSeconds(config)).toBe(10 + 180 + 60)
  })

  it('starts with the prep countdown', () => {
    const snapshot = intervalSnapshot(config, 0)
    expect(snapshot.phase).toBe('prep')
    expect(snapshot.remainingSec).toBe(10)
    expect(snapshot.completedRounds).toBe(0)
  })

  it('enters round one after prep', () => {
    const snapshot = intervalSnapshot(config, 12_000)
    expect(snapshot.phase).toBe('round')
    expect(snapshot.round).toBe(1)
    expect(snapshot.remainingSec).toBe(58)
    expect(snapshot.roundElapsedSec).toBe(2)
  })

  it('moves to rest and then to the next round', () => {
    const rest = intervalSnapshot(config, (10 + 60 + 5) * 1000)
    expect(rest.phase).toBe('rest')
    expect(rest.remainingSec).toBe(25)
    expect(rest.completedRounds).toBe(1)

    const second = intervalSnapshot(config, (10 + 90 + 1) * 1000)
    expect(second.phase).toBe('round')
    expect(second.round).toBe(2)
  })

  it('skips the last rest and finishes after the final round', () => {
    const lastRoundEnd = (10 + 2 * 90 + 60 - 1) * 1000
    expect(intervalSnapshot(config, lastRoundEnd).phase).toBe('round')
    const done = intervalSnapshot(config, totalIntervalSeconds(config) * 1000 + 1)
    expect(done.phase).toBe('done')
    expect(done.completedRounds).toBe(3)
    expect(done.remainingSec).toBe(0)
  })

  it('flags the warning window near the end of a round', () => {
    const nearEnd = intervalSnapshot(config, (10 + 60 - 3) * 1000)
    expect(nearEnd.phase).toBe('round')
    expect(nearEnd.isWarning).toBe(true)
  })

  it('clamps invalid configuration values', () => {
    const normalized = normalizeIntervalConfig({ rounds: 0, roundSec: -5, restSec: 99999 })
    expect(normalized.rounds).toBe(1)
    expect(normalized.roundSec).toBe(5)
    expect(normalized.restSec).toBe(1800)
  })
})

describe('rest and session clocks', () => {
  it('counts rest down from an absolute end time', () => {
    expect(restRemaining(1_000_000 + 12_500, 1_000_000)).toBe(13)
    expect(restRemaining(1_000_000, 1_000_000)).toBe(0)
  })

  it('subtracts paused time from the workout clock', () => {
    expect(activeElapsedMs(0, 60_000, null, 0)).toBe(60_000)
    expect(activeElapsedMs(0, 60_000, 40_000, 0)).toBe(40_000)
    expect(activeElapsedMs(0, 60_000, null, 15_000)).toBe(45_000)
  })

  it('scales auto rest by set type', () => {
    expect(autoRestSeconds('warmup', 100)).toBe(60)
    expect(autoRestSeconds('drop', 100)).toBe(50)
    expect(autoRestSeconds('failure', 100)).toBe(120)
    expect(autoRestSeconds('normal', 100)).toBe(100)
  })
})
