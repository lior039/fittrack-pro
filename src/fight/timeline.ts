import { getTechnique, type Discipline } from './catalog'
import { CATEGORY_LABELS, DRILLS, drillExecSec, getDrill, sequenceLabel, sequenceSpoken } from './drills'
import { getSessionSpec, PLAN_REVISION, type RoundSpec, type SessionSpec } from './curriculum'
import {
  checkTechnique,
  effectiveStance,
  NO_DAY_OPTIONS,
  validateSequence,
  type DayOptions,
  type FightProfile,
  type TrainingContext,
} from './safety'

export const TIMELINE_VERSION = 1

export type BlockKind = 'warmup' | 'instruction' | 'round' | 'rest' | 'cooldown' | 'support'

export interface Cue {
  /** Seconds from block start. */
  atSec: number
  text: string
  spoken: string
  kind: 'call' | 'info' | 'time'
  /** Technique ids for calls, re-validated at playback. */
  seq: string[] | null
  /** Seconds reserved for speech + execution + reset. */
  spanSec: number
}

export interface Block {
  id: string
  kind: BlockKind
  durationSec: number
  title: string
  guidance: string
  context: TrainingContext | 'none'
  discipline: Discipline
  roundNumber: number | null
  cues: Cue[]
}

export interface Timeline {
  id: string
  version: number
  planRevision: string
  source: 'plan' | 'drill' | 'recovery' | 'custom'
  title: string
  objective: string
  discipline: Discipline
  totalSec: number
  seed: number
  tempo: FightProfile['tempo']
  stance: 'orthodox' | 'southpaw'
  planRef: { week: number; slot: number } | null
  selfCheck: string
  easier: string
  effort: string
  equipment: string
  /** Notes about substitutions or context changes made while compiling. */
  notes: string[]
  /** Day toggles the timeline was compiled with; playback re-checks cues against them. */
  day?: DayOptions
  blocks: Block[]
}

/* ------------------------------------------------------------------ helpers */

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function hashString(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

const TEMPO = {
  slow: { exec: 1.6, reset: 3, speech: 1.15 },
  normal: { exec: 1, reset: 2, speech: 1 },
  fast: { exec: 0.75, reset: 1.2, speech: 0.95 },
} as const

/** Conservative estimate of Hebrew speech length. */
export function speechSec(text: string, tempo: FightProfile['tempo'] = 'normal'): number {
  return (0.4 + text.length * 0.075) * TEMPO[tempo].speech
}

const ROUNDS_WORD = ['', 'סיבוב אחד', 'שני סיבובים', 'שלושה סיבובים', 'ארבעה סיבובים', 'חמישה סיבובים', 'שישה סיבובים']

export function remainingRoundsText(count: number): string {
  if (count <= 0) return 'זה היה הסיבוב האחרון.'
  return count === 1 ? 'מנוחה. נשאר סיבוב אחד.' : `מנוחה. נשארו ${ROUNDS_WORD[count] ?? `${count} סיבובים`}.`
}

const CONTEXT_LABEL: Record<TrainingContext, string> = { shadow: 'צל', bag: 'שק' }
const DISCIPLINE_LABEL: Record<Discipline, string> = { boxing: 'אגרוף', muaythai: 'מואי תאי', fitness: 'כושר' }

/** A pool entry is a drill id or a single technique id that is itself a recovery move. */
export function poolEntrySeq(entry: string): string[] {
  return getDrill(entry)?.seq ?? [entry]
}

export interface Call {
  seq: string[]
  label: string
  spoken: string
}

/** Validated calls for a pool. Blocked entries use their substitute or are dropped. */
export function resolvePool(
  pool: string[],
  profile: FightProfile,
  context: TrainingContext,
  day: DayOptions,
  week: number | null,
): { calls: Call[]; substituted: number; dropped: number } {
  const calls: Call[] = []
  let substituted = 0
  let dropped = 0
  for (const entry of pool) {
    const seq = poolEntrySeq(entry)
    const result = validateSequence(seq, profile, { context, day, week })
    const finalSeq = result.ok ? seq : result.substitute
    if (!finalSeq) {
      dropped += 1
      continue
    }
    if (!result.ok) substituted += 1
    if (calls.some((c) => c.seq.join('|') === finalSeq.join('|'))) continue
    calls.push({ seq: finalSeq, label: sequenceLabel(finalSeq), spoken: sequenceSpoken(finalSeq) })
  }
  return { calls, substituted, dropped }
}

/** Always-valid hands-only fallback for an empty eligible pool. */
export const FALLBACK_POOL = ['bx-01', 'guard', 'step-back']

/* --------------------------------------------------------------- cue builder */

function callCues(
  calls: Call[],
  durationSec: number,
  startSec: number,
  mode: 'predictable' | 'random',
  tempo: FightProfile['tempo'],
  rng: () => number,
  reserved: { from: number; to: number }[],
): Cue[] {
  const cues: Cue[] = []
  if (calls.length === 0) return cues
  const f = TEMPO[tempo]
  let t = startSec
  let index = 0
  let previous = -1
  // Leave the last seconds free: a call that cannot finish is never started.
  const endLimit = durationSec - 2
  for (let guard = 0; guard < 500; guard += 1) {
    let pick = index % calls.length
    if (mode === 'random') {
      pick = Math.floor(rng() * calls.length)
      if (calls.length > 1 && pick === previous) pick = (pick + 1 + Math.floor(rng() * (calls.length - 1))) % calls.length
    }
    const call = calls[pick] as Call
    const talk = speechSec(call.spoken, tempo)
    const span = talk + drillExecSec(call.seq) * f.exec + f.reset
    const clash = reserved.find((r) => t < r.to && t + talk > r.from)
    if (clash) {
      t = clash.to
      continue
    }
    if (t + span > endLimit) break
    cues.push({ atSec: round1(t), text: call.label, spoken: call.spoken, kind: 'call', seq: call.seq, spanSec: round1(span) })
    previous = pick
    index += 1
    t += span
  }
  return cues
}

function round1(value: number): number {
  return Math.round(value * 10) / 10
}

function info(atSec: number, text: string, kind: Cue['kind'] = 'info', tempo: FightProfile['tempo'] = 'normal'): Cue {
  return { atSec, text, spoken: text, kind, seq: null, spanSec: round1(speechSec(text, tempo)) }
}

/* ----------------------------------------------------------------- compiler */

export interface CompileOptions {
  minutes: 15 | 20 | 30 | 45 | 60
  day?: DayOptions
  seed?: number
}

const WARMUP_SCRIPT = [
  'חימום עדין: הליכה במקום ותנועת ידיים רגועה.',
  'סיבובי כתפיים איטיים, רק בטווח נוח.',
  'סיבובי אגן וניידות קרסול.',
  'עמידה וצל קל, בלי כוח.',
  'תנועה קלה על כריות הרגליים.',
]
const COOLDOWN_SCRIPT = [
  'שחרור: הליכה רגועה ונשימה איטית.',
  'סיבובי כתפיים וגב עליון בטווח נוח.',
  'ניידות אגן וקרסול, בלי מתיחות בכוח.',
  'נשימה ארוכה. שים לב איך הגוף מרגיש.',
]

function scripted(lines: string[], durationSec: number, tempo: FightProfile['tempo']): Cue[] {
  const step = durationSec / lines.length
  return lines.map((line, i) => info(round1(i * step + 1), line, 'info', tempo))
}

const SIZES: Record<CompileOptions['minutes'], { warmup: number; learn: number; cooldown: number; support: number; maxRounds: number; maxBag: number }> = {
  15: { warmup: 240, learn: 120, cooldown: 180, support: 0, maxRounds: 2, maxBag: 1 },
  20: { warmup: 300, learn: 180, cooldown: 240, support: 0, maxRounds: 3, maxBag: 1 },
  30: { warmup: 300, learn: 300, cooldown: 240, support: 0, maxRounds: 5, maxBag: 2 },
  45: { warmup: 300, learn: 420, cooldown: 300, support: 300, maxRounds: 6, maxBag: 2 },
  60: { warmup: 300, learn: 480, cooldown: 360, support: 480, maxRounds: 6, maxBag: 3 },
}

export const ROUND_SEC = 120
export const REST_SEC = 60

/** Compiles a plan session into a versioned, ordered, validated timeline. */
export function compilePlanSession(
  spec: SessionSpec,
  profile: FightProfile,
  options: CompileOptions,
): Timeline {
  const day = options.day ?? NO_DAY_OPTIONS
  const size = SIZES[options.minutes]
  const total = options.minutes * 60
  const tempo = profile.tempo
  const id = `plan-w${String(spec.week).padStart(2, '0')}-${spec.role.toLowerCase()}-${options.minutes}`
  const seed = options.seed ?? hashString(id)
  const rng = mulberry32(seed)
  const notes: string[] = []

  const fixed = size.warmup + size.learn + size.cooldown + size.support
  const available = total - fixed
  const rounds = Math.max(1, Math.min(size.maxRounds, Math.floor((available + REST_SEC) / (ROUND_SEC + REST_SEC))))
  const leftover = available - (rounds * ROUND_SEC + (rounds - 1) * REST_SEC)
  // Spare time goes to instruction and support work, never to extra hard bag work.
  const toSupport = size.support > 0 ? Math.floor(leftover / 2) : 0
  const learnSec = size.learn + leftover - toSupport
  const supportSec = size.support + toSupport

  const roundSpecs: RoundSpec[] = []
  let bagCount = 0
  for (let i = 0; i < rounds; i += 1) {
    const base = spec.rounds[i % spec.rounds.length] as RoundSpec
    let context = base.context
    if (context === 'bag') {
      if (!profile.hasBag || day.noBag) {
        context = 'shadow'
        if (!notes.includes('no-bag')) notes.push('no-bag')
      } else if (bagCount >= size.maxBag) context = 'shadow'
      else bagCount += 1
    }
    roundSpecs.push({ ...base, context })
  }

  const resolved = roundSpecs.map((round) => {
    let r = resolvePool(round.pool, profile, round.context, day, spec.week)
    if (r.substituted > 0 && !notes.includes('substituted')) notes.push('substituted')
    if (r.calls.length === 0) {
      notes.push('fallback-pool')
      r = resolvePool(FALLBACK_POOL, profile, round.context, day, null)
    }
    return { ...round, calls: r.calls }
  })

  const blocks: Block[] = []
  const push = (block: Omit<Block, 'id'>) => blocks.push({ ...block, id: `${id}-b${blocks.length}` })

  push({
    kind: 'warmup',
    durationSec: size.warmup,
    title: 'חימום עדין',
    guidance: 'תנועה קלה, כתפיים בטווח נוח, עמידה וצל קל.',
    context: 'none',
    discipline: spec.rounds[0]?.discipline ?? 'boxing',
    roundNumber: null,
    cues: scripted(size.warmup >= 300 ? WARMUP_SCRIPT : WARMUP_SCRIPT.slice(0, 4), size.warmup, tempo),
  })

  const focusLines = spec.focus
    .map((fid) => getTechnique(fid))
    .filter((t) => t && t.kind !== 'cue')
    .flatMap((t) => (t ? [`${t.he}: ${t.steps[0]}`] : []))
    .slice(0, 3)
  const learnScript = focusLines.map((line, i) => info(1 + i * 12, line, 'info', tempo))
  const learnStart = Math.max(30, (learnScript.at(-1)?.atSec ?? 0) + (learnScript.at(-1)?.spanSec ?? 0) + 6)
  push({
    kind: 'instruction',
    durationSec: learnSec,
    title: 'למידה בצל',
    guidance: `${spec.objective} קודם לאט וצפוי, ורק אחר כך אקראי.`,
    context: 'shadow',
    discipline: spec.rounds[0]?.discipline ?? 'boxing',
    roundNumber: null,
    cues: [
      ...learnScript,
      ...callCues(resolved[0]?.calls ?? [], learnSec, learnStart, 'predictable', 'slow', rng, []),
    ],
  })

  resolved.forEach((round, i) => {
    const number = i + 1
    const opening = `סיבוב ${number} מתוך ${rounds}. ${CONTEXT_LABEL[round.context]}.`
    const warnAt = ROUND_SEC - 20
    const reserved = [{ from: 0, to: 4 }, { from: warnAt - 0.5, to: warnAt + 3 }]
    push({
      kind: 'round',
      durationSec: ROUND_SEC,
      title: `סיבוב ${number}: ${CONTEXT_LABEL[round.context]}`,
      guidance: round.calls.map((c) => c.label).join(' | '),
      context: round.context,
      discipline: round.discipline,
      roundNumber: number,
      cues: [
        info(0.5, opening, 'info', tempo),
        info(warnAt, 'עוד עשרים שניות לסיום.', 'time', tempo),
        ...callCues(round.calls, ROUND_SEC, 4, i === 0 ? 'predictable' : 'random', tempo, rng, reserved),
      ].sort((a, b) => a.atSec - b.atSec),
    })
    if (number < rounds) {
      const next = resolved[i + 1]
      const correction = getTechnique(spec.focus.find((f) => getTechnique(f)?.kind !== 'cue') ?? 'guard')?.correction ?? ''
      const change =
        next && next.discipline !== round.discipline ? ` הסבב הבא: ${DISCIPLINE_LABEL[next.discipline]}.` : ''
      push({
        kind: 'rest',
        durationSec: REST_SEC,
        title: 'מנוחה',
        guidance: 'נשימה רגועה. מים אם צריך.',
        context: 'none',
        discipline: round.discipline,
        roundNumber: null,
        cues: [
          info(0.5, remainingRoundsText(rounds - number), 'info', tempo),
          info(6, number === 1 ? 'היד חזרה לגארד? נשארת בשיווי משקל?' : `תיקון אחד: ${correction}`, 'info', tempo),
          info(22, `הסבב הבא: ${next?.calls[0]?.label ?? ''}.${change}`, 'info', tempo),
          info(38, 'מים אם צריך.', 'info', tempo),
          info(REST_SEC - 10, 'עוד עשר שניות מתחילים.', 'time', tempo),
        ],
      })
    }
  })

  if (supportSec > 0) {
    const strength = DRILLS.filter((d) => d.category === 'strength').map((d) => d.id)
    const picks = [0, 1, 2, 3].map((k) => strength[(spec.week + k * 3) % strength.length] as string)
    const support = resolvePool(picks, profile, 'shadow', day, null)
    push({
      kind: 'support',
      durationSec: supportSec,
      title: CATEGORY_LABELS.strength,
      guidance: 'גוף-משקל מבוקר. אפשר להקטין טווח או לדלג. בלי כאב.',
      context: 'none',
      discipline: 'fitness',
      roundNumber: null,
      cues: support.calls.map((c, k) =>
        info(round1(1 + (k * supportSec) / support.calls.length), `${c.label}. קצב איטי ונשימה רגועה.`, 'call', tempo),
      ),
    })
  }

  push({
    kind: 'cooldown',
    durationSec: size.cooldown,
    title: 'שחרור',
    guidance: 'נשימה רגועה וניידות בלי כאב.',
    context: 'none',
    discipline: 'fitness',
    roundNumber: null,
    cues: scripted(COOLDOWN_SCRIPT, size.cooldown, tempo),
  })

  const totalSec = blocks.reduce((sum, b) => sum + b.durationSec, 0)
  const disciplines = new Set(resolved.map((r) => r.discipline))
  return {
    id,
    version: TIMELINE_VERSION,
    planRevision: PLAN_REVISION,
    source: 'plan',
    title: spec.title,
    objective: spec.objective,
    discipline: disciplines.size === 1 ? (resolved[0]?.discipline ?? 'boxing') : 'boxing',
    totalSec,
    seed,
    tempo,
    stance: effectiveStance(profile),
    planRef: { week: spec.week, slot: spec.slot },
    selfCheck: spec.selfCheck,
    easier: spec.easier,
    effort: spec.effort,
    equipment: bagCount > 0 ? 'שק תלוי, כפפות ועטיפות' : 'בלי ציוד (צל)',
    notes,
    day,
    blocks,
  }
}

export function compilePlan(week: number, slot: number, profile: FightProfile, options: CompileOptions): Timeline | null {
  const spec = getSessionSpec(week, slot)
  return spec ? compilePlanSession(spec, profile, options) : null
}

/** Reusable 5-minute defense drill for users who have already warmed up (exactly 300 s). */
export function compileDefenseDrill(profile: FightProfile, day: DayOptions = NO_DAY_OPTIONS, seed = 7): Timeline {
  const rng = mulberry32(seed)
  const week = profile.plan.week
  let calls = resolvePool(['df-01', 'df-02', 'df-03', 'df-17', 'df-06', 'df-09'], profile, 'shadow', day, week).calls
  if (calls.length === 0) calls = resolvePool(FALLBACK_POOL, profile, 'shadow', day, null).calls
  const id = 'drill-defense-5'
  const blocks: Block[] = [
    {
      id: `${id}-b0`,
      kind: 'instruction',
      durationSec: 60,
      title: 'הגנה: חזרה צפויה',
      guidance: 'אות של מכה ישרה, תגובה שמרנית אחת, חזרה לגארד.',
      context: 'shadow',
      discipline: 'boxing',
      roundNumber: null,
      cues: [info(1, 'רק אם כבר התחממת. קצב איטי, צל בלבד.'), ...callCues(calls, 60, 8, 'predictable', 'slow', rng, [])],
    },
    {
      id: `${id}-b1`,
      kind: 'round',
      durationSec: 120,
      title: 'סיבוב 1: צל',
      guidance: calls.map((c) => c.label).join(' | '),
      context: 'shadow',
      discipline: 'boxing',
      roundNumber: 1,
      cues: [
        info(0.5, 'סיבוב 1 מתוך 2. צל.'),
        info(100, 'עוד עשרים שניות לסיום.', 'time'),
        ...callCues(calls, 120, 4, 'predictable', profile.tempo, rng, [{ from: 99.5, to: 103 }]),
      ].sort((a, b) => a.atSec - b.atSec),
    },
    {
      id: `${id}-b2`,
      kind: 'rest',
      durationSec: 30,
      title: 'מנוחה',
      guidance: 'נשימה.',
      context: 'none',
      discipline: 'boxing',
      roundNumber: null,
      cues: [info(0.5, remainingRoundsText(1)), info(20, 'עוד עשר שניות מתחילים.', 'time')],
    },
    {
      id: `${id}-b3`,
      kind: 'round',
      durationSec: 90,
      title: 'סיבוב 2: צל אקראי',
      guidance: calls.map((c) => c.label).join(' | '),
      context: 'shadow',
      discipline: 'boxing',
      roundNumber: 2,
      cues: [
        info(0.5, 'סיבוב 2 מתוך 2. אקראי.'),
        info(70, 'עוד עשרים שניות לסיום.', 'time'),
        ...callCues(calls, 90, 4, 'random', profile.tempo, rng, [{ from: 69.5, to: 73 }]),
      ].sort((a, b) => a.atSec - b.atSec),
    },
  ]
  return {
    id,
    version: TIMELINE_VERSION,
    planRevision: PLAN_REVISION,
    source: 'drill',
    title: 'תרגיל הגנה של חמש דקות',
    objective: 'חזרה על תגובה לאות של מכה ישרה. לא מחליף חימום.',
    discipline: 'boxing',
    totalSec: 300,
    seed,
    tempo: profile.tempo,
    stance: effectiveStance(profile),
    planRef: null,
    selfCheck: 'אחרי כל תגובה חזרת לעמידה מלאה?',
    easier: 'רק צעד אחורה כתגובה.',
    effort: 'מאמץ קל.',
    equipment: 'בלי ציוד (צל)',
    notes: [],
    day,
    blocks,
  }
}

/** Gentle recovery option: mobility and breathing only, no rounds (15 min). */
export function compileRecovery(profile: FightProfile): Timeline {
  const id = 'recovery-15'
  const pool = DRILLS.filter((d) => d.category === 'mobility').map((d) => d.id)
  const calls = resolvePool(pool, profile, 'shadow', NO_DAY_OPTIONS, null).calls
  const blocks: Block[] = [
    {
      id: `${id}-b0`,
      kind: 'warmup',
      durationSec: 180,
      title: 'תנועה רגועה',
      guidance: 'הליכה במקום ונשימה.',
      context: 'none',
      discipline: 'fitness',
      roundNumber: null,
      cues: scripted(WARMUP_SCRIPT.slice(0, 2), 180, profile.tempo),
    },
    {
      id: `${id}-b1`,
      kind: 'support',
      durationSec: 600,
      title: CATEGORY_LABELS.mobility,
      guidance: 'טווח נוח בלבד. אין צורך להגיע לשום גובה.',
      context: 'none',
      discipline: 'fitness',
      roundNumber: null,
      cues: calls.map((c, k) => info(round1(1 + (k * 600) / calls.length), `${c.label}. לאט ובנוחות.`, 'call')),
    },
    {
      id: `${id}-b2`,
      kind: 'cooldown',
      durationSec: 120,
      title: 'נשימה',
      guidance: 'שאיפה דרך האף, נשיפה ארוכה.',
      context: 'none',
      discipline: 'fitness',
      roundNumber: null,
      cues: scripted(COOLDOWN_SCRIPT.slice(3), 120, profile.tempo),
    },
  ]
  return {
    id,
    version: TIMELINE_VERSION,
    planRevision: PLAN_REVISION,
    source: 'recovery',
    title: 'התאוששות קלה',
    objective: 'ניידות ונשימה. בלי סיבובים ובלי שק.',
    discipline: 'fitness',
    totalSec: 900,
    seed: 1,
    tempo: profile.tempo,
    stance: effectiveStance(profile),
    planRef: null,
    selfCheck: 'הגוף מרגיש רגוע יותר מאשר בהתחלה?',
    easier: 'רק הליכה ונשימה.',
    effort: 'מאמץ קל מאוד.',
    equipment: 'בלי ציוד',
    notes: [],
    blocks,
  }
}

/** Custom rounds built from the combo builder (already validated by the caller). */
export function compileCustom(
  title: string,
  calls: Call[],
  rounds: number,
  context: TrainingContext,
  profile: FightProfile,
  seed = 11,
): Timeline {
  const rng = mulberry32(seed)
  const id = `custom-${hashString(title + calls.map((c) => c.seq.join(',')).join('|'))}`
  const blocks: Block[] = []
  for (let i = 0; i < rounds; i += 1) {
    blocks.push({
      id: `${id}-b${blocks.length}`,
      kind: 'round',
      durationSec: ROUND_SEC,
      title: `סיבוב ${i + 1}: ${CONTEXT_LABEL[context]}`,
      guidance: calls.map((c) => c.label).join(' | '),
      context,
      discipline: 'boxing',
      roundNumber: i + 1,
      cues: [
        info(0.5, `סיבוב ${i + 1} מתוך ${rounds}.`),
        info(100, 'עוד עשרים שניות לסיום.', 'time'),
        ...callCues(calls, ROUND_SEC, 4, 'random', profile.tempo, rng, [{ from: 99.5, to: 103 }]),
      ].sort((a, b) => a.atSec - b.atSec),
    })
    if (i < rounds - 1) {
      blocks.push({
        id: `${id}-b${blocks.length}`,
        kind: 'rest',
        durationSec: REST_SEC,
        title: 'מנוחה',
        guidance: 'נשימה רגועה.',
        context: 'none',
        discipline: 'boxing',
        roundNumber: null,
        cues: [info(0.5, remainingRoundsText(rounds - i - 1)), info(50, 'עוד עשר שניות מתחילים.', 'time')],
      })
    }
  }
  return {
    id,
    version: TIMELINE_VERSION,
    planRevision: PLAN_REVISION,
    source: 'custom',
    title,
    objective: 'סבבים מותאמים אישית. מומלץ להתחמם קודם.',
    discipline: 'boxing',
    totalSec: blocks.reduce((s, b) => s + b.durationSec, 0),
    seed,
    tempo: profile.tempo,
    stance: effectiveStance(profile),
    planRef: null,
    selfCheck: 'כל קומבינציה הסתיימה בחזרה לגארד?',
    easier: 'פחות סיבובים.',
    effort: 'מאמץ קל-בינוני.',
    equipment: context === 'bag' ? 'שק תלוי, כפפות ועטיפות' : 'בלי ציוד (צל)',
    notes: [],
    blocks,
  }
}

/** Playback-time re-check: a cue whose techniques are no longer allowed is suppressed. */
export function cueAllowed(cue: Cue, block: Block, profile: FightProfile, day: DayOptions = NO_DAY_OPTIONS): boolean {
  if (!cue.seq) return true
  const context = block.context === 'bag' ? 'bag' : 'shadow'
  return cue.seq.every((id) => checkTechnique(id, profile, { context, day, week: null }).ok)
}

export function blockStarts(timeline: Timeline): number[] {
  const starts: number[] = []
  let t = 0
  for (const block of timeline.blocks) {
    starts.push(t)
    t += block.durationSec
  }
  return starts
}
