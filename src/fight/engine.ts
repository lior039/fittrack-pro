import { blockStarts, type Block, type BlockKind, type Timeline } from './timeline'

/**
 * Deterministic session state machine. Every surface reads from it.
 * Time is derived from a monotonic clock and deadlines, never from counting ticks.
 * All functions are pure: they take `nowMs` (performance.now) and return a new state.
 */

export type RunStatus =
  | 'ready'
  | 'setup' // glove countdown or resume countdown, outside the timeline
  | 'running'
  | 'paused'
  | 'interrupted' // restored after reload/close; never advanced while away
  | 'completed'
  | 'ended-early'

export interface Segment {
  fromMs: number
  toMs: number
}

export interface RunState {
  id: string
  timeline: Timeline
  status: RunStatus
  /** Timeline position (ms) at the anchor. */
  posMs: number
  /** Monotonic time when the current running segment started; null when not running. */
  anchorMono: number | null
  /** Setup countdown deadline (monotonic) while status === 'setup'. */
  setupEndsMono: number | null
  setupKind: 'gloves' | 'resume' | null
  /** Extra milliseconds added to blocks (extended rest). */
  extraMs: Record<string, number>
  /** Closed running segments in timeline coordinates. */
  segments: Segment[]
  skipped: string[]
  pauses: number
  startedAt: string | null
  endedAt: string | null
  /** Wall-clock ISO time of the last persisted checkpoint. */
  savedAt: string | null
}

export function createRun(id: string, timeline: Timeline): RunState {
  return {
    id,
    timeline,
    status: 'ready',
    posMs: 0,
    anchorMono: null,
    setupEndsMono: null,
    setupKind: null,
    extraMs: {},
    segments: [],
    skipped: [],
    pauses: 0,
    startedAt: null,
    endedAt: null,
    savedAt: null,
  }
}

export function blockDurationMs(state: RunState, block: Block): number {
  return block.durationSec * 1000 + (state.extraMs[block.id] ?? 0)
}

export function totalMs(state: RunState): number {
  return state.timeline.blocks.reduce((sum, b) => sum + blockDurationMs(state, b), 0)
}

export function positionMs(state: RunState, nowMs: number): number {
  if (state.status !== 'running' || state.anchorMono === null) return state.posMs
  return Math.min(totalMs(state), state.posMs + Math.max(0, nowMs - state.anchorMono))
}

export interface Located {
  index: number
  block: Block
  startMs: number
  endMs: number
  inBlockMs: number
  remainingMs: number
}

export function locate(state: RunState, posMs: number): Located {
  const blocks = state.timeline.blocks
  let start = 0
  for (let index = 0; index < blocks.length; index += 1) {
    const block = blocks[index] as Block
    const end = start + blockDurationMs(state, block)
    if (posMs < end || index === blocks.length - 1) {
      const clamped = Math.min(Math.max(posMs, start), end)
      return { index, block, startMs: start, endMs: end, inBlockMs: clamped - start, remainingMs: end - clamped }
    }
    start = end
  }
  throw new Error('empty timeline')
}

function closeSegment(state: RunState, nowMs: number): RunState {
  if (state.status !== 'running' || state.anchorMono === null) return state
  const to = positionMs(state, nowMs)
  const segments = to > state.posMs ? [...state.segments, { fromMs: state.posMs, toMs: to }] : state.segments
  return { ...state, posMs: to, anchorMono: null, segments }
}

/** Reaching the end counts as completed only when most of it was practiced, so skipping through is not completion. */
export const COMPLETION_SHARE = 0.8

function endStatus(state: RunState): 'completed' | 'ended-early' {
  const practiced = state.segments.reduce((sum, s) => sum + (s.toMs - s.fromMs), 0)
  return practiced >= totalMs(state) * COMPLETION_SHARE ? 'completed' : 'ended-early'
}

/** Starts from ready. With a countdown the timeline waits until the countdown deadline. */
export function start(state: RunState, nowMs: number, countdownSec: number, wallIso: string): RunState {
  if (state.status !== 'ready') return state
  const base = { ...state, startedAt: wallIso }
  if (countdownSec > 0) {
    return { ...base, status: 'setup', setupKind: 'gloves', setupEndsMono: nowMs + countdownSec * 1000 }
  }
  return { ...base, status: 'running', anchorMono: nowMs }
}

/** Advances deadline-based transitions. Safe to call at any rate; result depends only on time. */
export function tick(state: RunState, nowMs: number, wallIso: string): RunState {
  let next = state
  if (next.status === 'setup' && next.setupEndsMono !== null && nowMs >= next.setupEndsMono) {
    // The timeline starts at the deadline, not at the (possibly late) tick.
    next = { ...next, status: 'running', anchorMono: next.setupEndsMono, setupEndsMono: null, setupKind: null }
  }
  if (next.status === 'running' && positionMs(next, nowMs) >= totalMs(next)) {
    const anchor = next.anchorMono ?? nowMs
    const endMono = anchor + (totalMs(next) - next.posMs)
    const closed = closeSegment(next, endMono)
    next = { ...closed, status: endStatus(closed), endedAt: wallIso }
  }
  return next
}

export function pause(state: RunState, nowMs: number): RunState {
  if (state.status === 'setup') {
    // Pausing a countdown returns to the pre-countdown state without consuming time.
    return {
      ...state,
      status: state.setupKind === 'gloves' ? 'ready' : 'paused',
      setupEndsMono: null,
      setupKind: null,
      startedAt: state.setupKind === 'gloves' ? null : state.startedAt,
    }
  }
  if (state.status !== 'running') return state
  return { ...closeSegment(state, nowMs), status: 'paused', pauses: state.pauses + 1 }
}

/** Resume from paused/interrupted with an explicit short countdown. */
export function resume(state: RunState, nowMs: number, countdownSec = 3): RunState {
  if (state.status !== 'paused' && state.status !== 'interrupted') return state
  if (countdownSec <= 0) return { ...state, status: 'running', anchorMono: nowMs }
  return { ...state, status: 'setup', setupKind: 'resume', setupEndsMono: nowMs + countdownSec * 1000 }
}

/** Skips the rest of the current block; the skipped part is never counted as practice. */
export function skip(state: RunState, nowMs: number): RunState {
  if (!['running', 'paused', 'interrupted'].includes(state.status)) return state
  const wasRunning = state.status === 'running'
  const closed = closeSegment(state, nowMs)
  const here = locate(closed, closed.posMs)
  const skipped = closed.skipped.includes(here.block.id) ? closed.skipped : [...closed.skipped, here.block.id]
  const last = here.index === closed.timeline.blocks.length - 1
  if (last) return { ...closed, skipped, posMs: here.endMs, status: endStatus(closed), anchorMono: null }
  return { ...closed, skipped, posMs: here.endMs, anchorMono: wasRunning ? nowMs : null }
}

/** Jumps back to the start of the current block (repeat instruction). Practice time stays honest. */
export function repeatBlock(state: RunState, nowMs: number): RunState {
  if (!['running', 'paused', 'interrupted'].includes(state.status)) return state
  const wasRunning = state.status === 'running'
  const closed = closeSegment(state, nowMs)
  const here = locate(closed, closed.posMs)
  if (here.block.kind === 'round') return state // rounds are not rewound; it would inflate round counts
  return { ...closed, posMs: here.startMs, anchorMono: wasRunning ? nowMs : null }
}

/** Adds time to the current rest block only. Warm-up and rest can grow, never shrink below plan. */
export function extendRest(state: RunState, nowMs: number, seconds: number): RunState {
  const here = locate(state, positionMs(state, nowMs))
  if (here.block.kind !== 'rest' || seconds <= 0) return state
  const extra = (state.extraMs[here.block.id] ?? 0) + seconds * 1000
  return { ...state, extraMs: { ...state.extraMs, [here.block.id]: Math.min(extra, 180_000) } }
}

export function endEarly(state: RunState, nowMs: number, wallIso: string): RunState {
  if (state.status === 'completed' || state.status === 'ended-early') return state
  const closed = state.status === 'setup' ? { ...state, setupEndsMono: null, setupKind: null } : closeSegment(state, nowMs)
  return { ...closed, status: 'ended-early', anchorMono: null, endedAt: wallIso }
}

/** Snapshot for persistence: running segments are closed so nothing depends on the monotonic clock. */
export function checkpoint(state: RunState, nowMs: number, wallIso: string): RunState {
  if (state.status === 'running') {
    const closed = closeSegment(state, nowMs)
    return { ...closed, status: 'running', anchorMono: null, savedAt: wallIso }
  }
  if (state.status === 'setup') return { ...pause(state, nowMs), savedAt: wallIso }
  return { ...state, savedAt: wallIso }
}

/**
 * Restores a persisted state after reload. Active sessions become `interrupted` at the
 * last checkpoint: time spent away is never awarded.
 */
export function restore(saved: RunState): RunState {
  if (saved.status === 'running' || saved.status === 'setup' || saved.status === 'paused') {
    return { ...saved, status: 'interrupted', anchorMono: null, setupEndsMono: null, setupKind: null }
  }
  return saved
}

/* ------------------------------------------------------------------ summary */

export interface BlockSummary {
  blockId: string
  kind: BlockKind
  title: string
  plannedSec: number
  practicedSec: number
  skipped: boolean
}

export interface RunSummary {
  plannedSec: number
  practicedSec: number
  activeSec: number
  restSec: number
  roundsCompleted: number
  roundsPlanned: number
  blocks: BlockSummary[]
}

export function summarize(state: RunState, nowMs: number): RunSummary {
  const closed = closeSegment(state, nowMs)
  const starts = blockStarts(closed.timeline)
  let cursor = 0
  const blocks = closed.timeline.blocks.map((block, i) => {
    void starts[i]
    const from = cursor
    const to = cursor + blockDurationMs(closed, block)
    cursor = to
    const practicedMs = closed.segments.reduce(
      (sum, s) => sum + Math.max(0, Math.min(s.toMs, to) - Math.max(s.fromMs, from)),
      0,
    )
    return {
      blockId: block.id,
      kind: block.kind,
      title: block.title,
      plannedSec: block.durationSec,
      practicedSec: Math.round(practicedMs / 1000),
      skipped: closed.skipped.includes(block.id),
    }
  })
  const sum = (filter: (b: BlockSummary) => boolean) =>
    blocks.filter(filter).reduce((s, b) => s + b.practicedSec, 0)
  const rounds = blocks.filter((b) => b.kind === 'round')
  return {
    plannedSec: closed.timeline.totalSec,
    practicedSec: sum(() => true),
    activeSec: sum((b) => b.kind !== 'rest'),
    restSec: sum((b) => b.kind === 'rest'),
    // A round counts only when at least 90% of it was actually practiced.
    roundsCompleted: rounds.filter((b) => !b.skipped && b.practicedSec >= b.plannedSec * 0.9).length,
    roundsPlanned: rounds.length,
    blocks,
  }
}
