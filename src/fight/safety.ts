import { getTechnique, type Stance, type Technique } from './catalog'
import { getDrill } from './drills'

export interface FightProfile {
  id: 'profile'
  version: 1
  stance: Stance | 'unsure'
  /** Practice stance used while `stance` is 'unsure' (preview both). */
  previewStance: Stance
  space: 'small' | 'medium' | 'large'
  hasBag: boolean
  limitations: { shoulder: boolean; knee: boolean; back: boolean; ankle: boolean }
  /** Middle kicks require every flag to be explicitly true. */
  middleKick: { comfortable: boolean; learned: boolean; bagAreaSuitable: boolean; spaceClear: boolean }
  /** Techniques the user marked as learned via self-report. */
  learned: string[]
  days: number
  minutes: 15 | 20 | 30 | 45 | 60
  tempo: 'slow' | 'normal' | 'fast'
  sound: { voice: boolean; bells: boolean; voiceVolume: number; bellVolume: number }
  gloveCountdownSec: 0 | 10 | 20 | 30
  plan: { week: number; slot: number; completedSessionIds: string[] }
  setupDone: boolean
  updatedAt: string
}

export function createDefaultProfile(now = new Date()): FightProfile {
  return {
    id: 'profile',
    version: 1,
    stance: 'unsure',
    previewStance: 'orthodox',
    space: 'medium',
    hasBag: true,
    limitations: { shoulder: false, knee: false, back: false, ankle: false },
    middleKick: { comfortable: false, learned: false, bagAreaSuitable: false, spaceClear: false },
    learned: [],
    days: 3,
    minutes: 20,
    tempo: 'normal',
    sound: { voice: true, bells: true, voiceVolume: 1, bellVolume: 0.8 },
    gloveCountdownSec: 20,
    plan: { week: 1, slot: 0, completedSessionIds: [] },
    setupDone: false,
    updatedAt: now.toISOString(),
  }
}

/** Merges stored data with defaults so new fields never break old records. */
export function normalizeProfile(input: Partial<FightProfile> | undefined): FightProfile {
  const d = createDefaultProfile()
  if (!input || typeof input !== 'object') return d
  const pick = <T>(value: unknown, allowed: readonly T[], fallback: T): T =>
    allowed.includes(value as T) ? (value as T) : fallback
  const bool = (value: unknown) => value === true
  const volume = (value: unknown, fallback: number) =>
    typeof value === 'number' && value >= 0 && value <= 1 ? value : fallback
  return {
    ...d,
    stance: pick(input.stance, ['orthodox', 'southpaw', 'unsure'] as const, d.stance),
    previewStance: pick(input.previewStance, ['orthodox', 'southpaw'] as const, d.previewStance),
    space: pick(input.space, ['small', 'medium', 'large'] as const, d.space),
    hasBag: input.hasBag !== false,
    limitations: {
      shoulder: bool(input.limitations?.shoulder),
      knee: bool(input.limitations?.knee),
      back: bool(input.limitations?.back),
      ankle: bool(input.limitations?.ankle),
    },
    middleKick: {
      comfortable: bool(input.middleKick?.comfortable),
      learned: bool(input.middleKick?.learned),
      bagAreaSuitable: bool(input.middleKick?.bagAreaSuitable),
      spaceClear: bool(input.middleKick?.spaceClear),
    },
    learned: Array.isArray(input.learned) ? input.learned.filter((id) => typeof id === 'string') : [],
    days: typeof input.days === 'number' && input.days >= 2 && input.days <= 4 ? input.days : d.days,
    minutes: pick(input.minutes, [15, 20, 30, 45, 60] as const, d.minutes),
    tempo: pick(input.tempo, ['slow', 'normal', 'fast'] as const, d.tempo),
    sound: {
      voice: input.sound?.voice !== false,
      bells: input.sound?.bells !== false,
      voiceVolume: volume(input.sound?.voiceVolume, d.sound.voiceVolume),
      bellVolume: volume(input.sound?.bellVolume, d.sound.bellVolume),
    },
    gloveCountdownSec: pick(input.gloveCountdownSec, [0, 10, 20, 30] as const, d.gloveCountdownSec),
    plan: {
      week:
        typeof input.plan?.week === 'number' && input.plan.week >= 1 && input.plan.week <= 12
          ? Math.floor(input.plan.week)
          : 1,
      slot:
        typeof input.plan?.slot === 'number' && input.plan.slot >= 0 && input.plan.slot <= 2
          ? Math.floor(input.plan.slot)
          : 0,
      completedSessionIds: Array.isArray(input.plan?.completedSessionIds)
        ? input.plan.completedSessionIds.filter((id) => typeof id === 'string')
        : [],
    },
    setupDone: bool(input.setupDone),
    updatedAt: typeof input.updatedAt === 'string' ? input.updatedAt : d.updatedAt,
  }
}

export function effectiveStance(profile: FightProfile): Stance {
  return profile.stance === 'unsure' ? profile.previewStance : profile.stance
}

export type TrainingContext = 'shadow' | 'bag'

/** Per-session toggles chosen on the "today" screen. */
export interface DayOptions {
  noKicks: boolean
  noBag: boolean
}

export const NO_DAY_OPTIONS: DayOptions = { noKicks: false, noBag: false }

export type BlockReason =
  | 'unknown-technique'
  | 'high-kick-disabled'
  | 'low-kick-bag-too-high'
  | 'middle-kick-not-confirmed'
  | 'kicks-off-today'
  | 'limitation'
  | 'shadow-only'
  | 'not-learned-yet'
  | 'no-bag'

export const REASON_TEXT: Record<BlockReason, string> = {
  'unknown-technique': 'טכניקה לא מוכרת — לא זמינה.',
  'high-kick-disabled': 'בעיטות גבוהות חסומות בכל מצבי האימון.',
  'low-kick-bag-too-high': 'השק תלוי גבוה מדי לבעיטות נמוכות.',
  'middle-kick-not-confirmed':
    'בעיטה אמצעית דורשת אישור מפורש: נוח לך, למדת, שטח המגע בשק מתאים והשטח פנוי.',
  'kicks-off-today': 'בחרת "בלי בעיטות" להיום.',
  limitation: 'מוסתר בגלל מגבלה שסימנת בפרופיל.',
  'shadow-only': 'מותר בצל בלבד, לא על השק.',
  'not-learned-yet': 'צריך קודם את השיעור הבסיסי של הטכניקה.',
  'no-bag': 'אין שק זמין — הסבב עובר לצל באותו משך.',
}

export interface CheckOptions {
  context: TrainingContext
  day?: DayOptions
  /** Plan week used to decide what has been taught. `null` skips the prerequisite gate. */
  week: number | null
}

/** Central rule: every selection AND playback path calls this. */
export function checkTechnique(
  id: string,
  profile: FightProfile,
  options: CheckOptions,
): { ok: true; technique: Technique } | { ok: false; reason: BlockReason } {
  const t = getTechnique(id)
  if (!t) return { ok: false, reason: 'unknown-technique' }
  const day = options.day ?? NO_DAY_OPTIONS
  const legWork = t.kind === 'kick' || t.kind === 'knee' || t.kind === 'check'

  if (t.kind === 'kick' && t.height === 'high') return { ok: false, reason: 'high-kick-disabled' }
  if (t.kind === 'kick' && t.height === 'low') return { ok: false, reason: 'low-kick-bag-too-high' }
  if (legWork && day.noKicks) return { ok: false, reason: 'kicks-off-today' }
  if (legWork && (profile.limitations.knee || profile.limitations.back)) {
    return { ok: false, reason: 'limitation' }
  }
  if (t.kind === 'kick') {
    const m = profile.middleKick
    const confirmed = m.comfortable && m.learned && m.bagAreaSuitable && m.spaceClear
    if (!confirmed || profile.space === 'small') return { ok: false, reason: 'middle-kick-not-confirmed' }
  }
  // Virtual cues and checks/knees are shadow rehearsal: the bag cannot confirm an evasion.
  if (options.context === 'bag' && (t.shadowOnly || t.kind === 'cue')) {
    return { ok: false, reason: 'shadow-only' }
  }
  if (options.week !== null && t.introWeek > options.week && !profile.learned.includes(t.id)) {
    return { ok: false, reason: 'not-learned-yet' }
  }
  return { ok: true, technique: t }
}

const RECOVERY_IDS = new Set([
  'guard-return',
  'reset-stance',
  'step-back',
  'angle-exit',
  'pivot',
  'guard',
  'pull-back',
  'cover',
])

/** Same-hand punch pairs that are natural; any other same-side consecutive punches are rejected. */
const SAME_SIDE_OK = new Set([
  'jab>jab',
  'jab>lead-hook',
  'jab>lead-uppercut',
  'jab>body-jab',
  'body-jab>jab',
  'lead-uppercut>lead-hook',
])

export type SequenceProblem =
  | { kind: 'empty' }
  | { kind: 'too-long' }
  | { kind: 'no-recovery' }
  | { kind: 'awkward-transition'; at: number }
  | { kind: 'blocked'; at: number; id: string; reason: BlockReason }

export const MAX_SEQUENCE = 7

/** Structural checks shared by authored drills and user-created combos. */
export function structuralProblems(seq: string[]): SequenceProblem[] {
  const problems: SequenceProblem[] = []
  if (seq.length === 0) return [{ kind: 'empty' }]
  if (seq.length > MAX_SEQUENCE) problems.push({ kind: 'too-long' })
  const techniques = seq.map((id) => getTechnique(id))
  const combat = techniques.some((t) => t && t.discipline.some((d) => d !== 'fitness') && t.kind !== 'mobility')
  const last = seq[seq.length - 1]
  if (combat && last && !RECOVERY_IDS.has(last)) problems.push({ kind: 'no-recovery' })
  for (let i = 1; i < techniques.length; i += 1) {
    const a = techniques[i - 1]
    const b = techniques[i]
    if (a?.kind === 'punch' && b?.kind === 'punch' && a.side === b.side) {
      if (!SAME_SIDE_OK.has(`${a.id}>${b.id}`)) problems.push({ kind: 'awkward-transition', at: i })
    }
    if (a?.kind === 'kick' && b?.kind === 'kick') problems.push({ kind: 'awkward-transition', at: i })
  }
  return problems
}

export type SequenceResult =
  | { ok: true; seq: string[] }
  | { ok: false; problems: SequenceProblem[]; substitute: string[] | null }

/**
 * Validates a sequence for this profile/context. When techniques are blocked it offers a
 * hands-only substitute that is itself fully valid, or null when none exists.
 */
export function validateSequence(seq: string[], profile: FightProfile, options: CheckOptions): SequenceResult {
  const structural = structuralProblems(seq)
  const blocked: SequenceProblem[] = []
  seq.forEach((id, at) => {
    const result = checkTechnique(id, profile, options)
    if (!result.ok) blocked.push({ kind: 'blocked', at, id, reason: result.reason })
  })
  if (structural.length === 0 && blocked.length === 0) return { ok: true, seq }

  let substitute: string[] | null = null
  if (structural.length === 0 && blocked.length > 0) {
    const candidate = seq.map((id) => {
      const blockedHere = blocked.some((p) => p.kind === 'blocked' && p.id === id)
      return blockedHere ? (getTechnique(id)?.substitute ?? '') : id
    })
    if (candidate.every(Boolean)) {
      const again = validateSequence(candidate, profile, options)
      substitute = again.ok ? candidate : null
    }
  }
  return { ok: false, problems: [...structural, ...blocked], substitute }
}

/** Resolves a drill for playback: original if valid, else substitute, else null (skip). */
export function resolveDrill(
  drillId: string,
  profile: FightProfile,
  options: CheckOptions,
): { seq: string[]; substituted: boolean } | null {
  const drill = getDrill(drillId)
  if (!drill) return null
  const result = validateSequence(drill.seq, profile, options)
  if (result.ok) return { seq: drill.seq, substituted: false }
  if (result.substitute) return { seq: result.substitute, substituted: true }
  return null
}

export function problemText(problem: SequenceProblem): string {
  switch (problem.kind) {
    case 'empty':
      return 'הרצף ריק.'
    case 'too-long':
      return `רצף ארוך מדי (עד ${MAX_SEQUENCE} פעולות).`
    case 'no-recovery':
      return 'כל רצף חייב להסתיים בחזרה לגארד, איפוס עמידה או יציאה.'
    case 'awkward-transition':
      return 'מעבר לא טבעי: אותה יד או רגל פעמיים ברצף בלי הכנה.'
    case 'blocked':
      return `${getTechnique(problem.id)?.he ?? problem.id}: ${REASON_TEXT[problem.reason]}`
  }
}
