import { getTechnique, type Discipline } from './catalog'

/** One primary category per drill, used for counting. */
export type DrillCategory =
  | 'boxing'
  | 'defense'
  | 'footwork'
  | 'thai'
  | 'reaction'
  | 'speed'
  | 'strength'
  | 'mobility'

export interface Drill {
  id: string
  category: DrillCategory
  /** Ordered technique ids. */
  seq: string[]
  /** Second response for two-choice decision drills (after the same cue). */
  alt: string[] | null
  discipline: Discipline
}

export const CATEGORY_LABELS: Record<DrillCategory, string> = {
  boxing: 'קומבינציות אגרוף',
  defense: 'הגנה וחזרה',
  footwork: 'עבודת רגליים וטווח',
  thai: 'מואי תאי ומשולב',
  reaction: 'תגובה והחלטה בצל',
  speed: 'מהירות, דיוק וקצב',
  strength: 'כוח וכושר',
  mobility: 'ניידות ושיווי משקל',
}

export const CATEGORY_TARGETS: Record<DrillCategory, number> = {
  boxing: 30,
  defense: 25,
  footwork: 20,
  thai: 20,
  reaction: 15,
  speed: 15,
  strength: 15,
  mobility: 10,
}

const G = 'guard-return'
const SB = 'step-back'
const AE = 'angle-exit'
const RS = 'reset-stance'
const CS = 'cue-straight'
const CH = 'cue-hook'
const CK = 'cue-kick'

type Row = string[] | [string[], string[]]

const TABLE: Record<DrillCategory, { prefix: string; discipline: Discipline; rows: Row[] }> = {
  boxing: {
    prefix: 'bx',
    discipline: 'boxing',
    rows: [
      ['jab', G],
      ['jab', SB],
      ['jab', 'jab', G],
      ['jab', 'cross', G],
      ['jab', 'cross', SB],
      ['jab', 'jab', 'cross', RS],
      ['jab', 'cross', 'jab', G],
      ['jab', 'cross', 'lead-hook', AE],
      ['jab', 'cross', 'lead-hook', G],
      ['jab', 'lead-hook', G],
      ['cross', 'lead-hook', SB],
      ['jab', 'cross', 'lead-hook', 'cross', SB],
      ['lead-hook', 'cross', G],
      ['jab', 'rear-uppercut', 'lead-hook', SB],
      ['jab', 'cross', 'lead-uppercut', 'cross', AE],
      ['lead-uppercut', 'lead-hook', 'cross', SB],
      ['rear-uppercut', 'lead-hook', 'cross', G],
      ['jab', 'body-jab', 'cross', SB],
      ['body-jab', 'jab', 'cross', G],
      ['jab', 'jab', 'cross', 'lead-hook', AE],
      ['cross', 'jab', SB],
      ['jab', 'rear-hook', 'lead-hook', SB],
      ['lead-hook', 'rear-hook', G],
      ['jab', 'cross', 'lead-hook', 'rear-hook', SB],
      ['jab', 'step-forward', 'jab', 'cross', SB],
      ['step-forward', 'jab', 'cross', SB],
      ['jab', 'cross', 'pivot'],
      ['jab', 'lead-hook', 'pivot'],
      ['jab', 'jab', SB],
      ['lead-uppercut', 'cross', 'lead-hook', G],
    ],
  },
  defense: {
    prefix: 'df',
    discipline: 'boxing',
    rows: [
      [CS, SB, G],
      [CS, SB, 'jab', G],
      [CS, 'parry', 'jab', G],
      [CS, 'parry', 'cross', SB],
      [CS, 'cover', 'jab', 'cross', SB],
      [CS, 'slip-outside', G],
      [CS, 'slip-outside', 'cross', G],
      [CS, 'slip-inside', 'lead-hook', SB],
      [CS, 'pull-back', 'cross', G],
      [CS, 'pull-back', 'jab', SB],
      [CH, 'cover', 'cross', G],
      [CH, 'roll', G],
      [CH, 'roll', 'cross', SB],
      [CH, SB, G],
      [CS, AE, G],
      [CS, SB, AE],
      [CS, 'parry', SB],
      [CS, 'cover', AE],
      [CS, 'slip-outside', SB],
      [CS, 'slip-inside', G],
      [CS, SB, 'jab', 'cross', AE],
      [CS, 'pivot', G],
      [CS, 'slip-outside', 'pivot'],
      [CH, 'cover', AE],
      [CS, 'parry', 'jab', 'jab', SB],
    ],
  },
  footwork: {
    prefix: 'fw',
    discipline: 'boxing',
    rows: [
      ['step-forward', RS],
      [SB, RS],
      ['step-forward', SB, RS],
      [SB, SB, RS],
      ['in-out', RS],
      ['step-lead-side', RS],
      ['step-rear-side', RS],
      ['step-lead-side', 'step-rear-side', RS],
      ['pivot', RS],
      [SB, AE],
      ['step-forward', 'step-lead-side', RS],
      ['step-forward', 'step-rear-side', RS],
      [SB, 'pivot'],
      ['in-out', AE],
      [SB, 'step-lead-side', RS],
      [SB, 'step-rear-side', RS],
      ['step-forward', 'pivot'],
      ['in-out', 'step-lead-side', RS],
      [AE, 'step-forward', RS],
      ['step-forward', 'step-forward', SB, SB, RS],
    ],
  },
  thai: {
    prefix: 'th',
    discipline: 'muaythai',
    rows: [
      ['stance-thai', 'guard', RS],
      ['stance-thai', 'jab', 'cross', G],
      ['stance-thai', 'single-leg-balance', RS],
      [CK, 'check', G],
      [CK, 'check', 'jab', G],
      [CK, SB, G],
      ['jab', 'cross', 'check', G],
      ['stance-thai', 'knee-shadow', G],
      ['jab', 'cross', 'knee-shadow', SB],
      ['jab', 'teep', G],
      ['teep', G],
      ['jab', SB, 'middle-kick', RS],
      ['jab', 'cross', 'middle-kick', G],
      [CK, 'check', 'cross', SB],
      ['stance-thai', 'jab', SB],
      ['stance-thai', 'cross', 'lead-hook', SB],
      ['single-leg-balance', 'check', RS],
      ['jab', 'jab', 'check', G],
      ['stance-thai', 'step-lead-side', 'jab', RS],
      [CS, 'cover', 'knee-shadow', G],
    ],
  },
  reaction: {
    prefix: 'rx',
    discipline: 'boxing',
    rows: [
      [[CS, SB, G], [CS, 'parry', G]],
      [[CS, 'slip-outside', G], [CS, SB, G]],
      [[CS, 'parry', 'jab', G], [CS, 'cover', G]],
      [[CH, 'cover', G], [CH, SB, G]],
      [[CH, 'roll', G], [CH, 'cover', 'jab', G]],
      [[CS, 'pull-back', 'cross', G], [CS, SB, 'jab', G]],
      [[CS, AE], [CS, SB, 'jab', G]],
      [[CS, 'slip-inside', 'lead-hook', G], [CS, 'slip-outside', 'cross', G]],
      [[CK, 'check', G], [CK, SB, 'jab', G]],
      [CS, 'parry', CH, 'cover', G],
      [[CS, SB, AE], [CS, 'pivot', G]],
      [[CH, SB, 'jab', G], [CH, 'cover', 'cross', G]],
      [[CS, 'cover', 'jab', 'cross', G], [CS, 'parry', 'cross', G]],
      [[CS, 'slip-outside', 'pivot'], [CS, 'pull-back', G]],
      [[CK, SB, 'jab', 'cross', G], [CK, 'check', 'cross', G]],
    ],
  },
  speed: {
    prefix: 'sp',
    discipline: 'boxing',
    rows: [
      ['jab', 'jab', 'jab', G],
      ['jab', 'cross', 'jab', 'cross', G],
      ['jab', 'step-forward', 'jab', SB],
      ['jab', 'jab', SB, 'jab', G],
      ['cross', 'jab', 'cross', SB],
      ['jab', 'cross', 'lead-hook', 'cross', 'lead-hook', G],
      ['jab', 'body-jab', 'jab', G],
      ['lead-uppercut', 'rear-uppercut', G],
      ['jab', 'cross', SB, 'jab', 'cross', AE],
      ['step-lead-side', 'jab', 'step-rear-side', 'cross', G],
      ['jab', 'pivot', 'jab', G],
      ['jab', 'jab', 'jab', 'cross', SB],
      ['cross', 'lead-hook', 'cross', G],
      ['jab', 'cross', 'jab', 'lead-hook', SB],
      ['rear-uppercut', 'lead-hook', 'rear-uppercut', G],
    ],
  },
  strength: {
    prefix: 'st',
    discipline: 'fitness',
    rows: [
      ['squat'],
      ['incline-pushup'],
      ['dead-bug'],
      ['side-plank'],
      ['glute-bridge'],
      ['split-stance-hold'],
      ['squat', 'incline-pushup'],
      ['dead-bug', 'side-plank'],
      ['glute-bridge', 'dead-bug'],
      ['squat', 'split-stance-hold'],
      ['incline-pushup', 'side-plank'],
      ['squat', 'glute-bridge'],
      ['split-stance-hold', 'guard'],
      ['squat', 'incline-pushup', 'dead-bug'],
      ['glute-bridge', 'side-plank', 'split-stance-hold'],
    ],
  },
  mobility: {
    prefix: 'mb',
    discipline: 'fitness',
    rows: [
      ['march', 'shoulder-circles'],
      ['thoracic-rotation'],
      ['hip-circles', 'ankle-rocks'],
      ['breathing'],
      ['single-leg-balance'],
      ['shoulder-circles', 'thoracic-rotation'],
      ['march', 'easy-bounce'],
      ['ankle-rocks', 'single-leg-balance'],
      ['hip-circles', 'breathing'],
      ['march', 'thoracic-rotation', 'breathing'],
    ],
  },
}

function isPair(row: Row): row is [string[], string[]] {
  return Array.isArray(row[0])
}

export const DRILLS: Drill[] = (Object.keys(TABLE) as DrillCategory[]).flatMap((category) => {
  const { prefix, discipline, rows } = TABLE[category]
  return rows.map((row, index) => ({
    id: `${prefix}-${String(index + 1).padStart(2, '0')}`,
    category,
    seq: isPair(row) ? row[0] : row,
    alt: isPair(row) ? row[1] : null,
    discipline,
  }))
})

export const DRILL_BY_ID: ReadonlyMap<string, Drill> = new Map(DRILLS.map((d) => [d.id, d]))

export function getDrill(id: string): Drill | undefined {
  return DRILL_BY_ID.get(id)
}

/** Display label, e.g. "ג׳אב · קרוס · חזרה לגארד". Unknown ids show as unavailable. */
export function sequenceLabel(seq: string[]): string {
  return seq.map((id) => getTechnique(id)?.he ?? 'לא זמין').join(' · ')
}

/** Spoken call: commas create short pauses in speech engines. */
export function sequenceSpoken(seq: string[]): string {
  return seq.map((id) => getTechnique(id)?.spoken ?? '').filter(Boolean).join(', ')
}

export function drillLabel(drill: Drill): string {
  const main = sequenceLabel(drill.seq)
  return drill.alt ? `${main}  או  ${sequenceLabel(drill.alt.slice(1))}` : main
}

/** Seconds needed to perform the drill once at normal tempo, including reset. */
export function drillExecSec(seq: string[]): number {
  return seq.reduce((total, id) => total + (getTechnique(id)?.execSec ?? 1.5), 0)
}

/** Optional 1–6 notation, e.g. "1-2-3". Non-punches keep their Hebrew name. */
export function numberNotation(seq: string[]): string {
  return seq
    .map((id) => {
      const t = getTechnique(id)
      if (!t) return '?'
      if (t.number !== null) return String(t.number)
      return t.he
    })
    .join(' · ')
}
