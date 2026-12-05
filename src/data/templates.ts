import type { RoutineItem, RoutineRecord } from '../db/types'

const FIXED_TIME = '2026-12-04T00:00:00.000Z'

let itemCounter = 0

function item(
  exerciseId: string,
  sets: number,
  repsLow: number,
  repsHigh: number,
  restSec: number,
  notes = '',
): RoutineItem {
  itemCounter += 1
  return { id: `item-${itemCounter}`, exerciseId, sets, repsLow, repsHigh, restSec, notes }
}

interface TemplateInput {
  key: string
  name: string
  description: string
  goal: string
  daysPerWeek: number
  items: RoutineItem[]
}

function build(input: TemplateInput): RoutineRecord {
  return {
    id: `routine-${input.key}`,
    name: input.name,
    description: input.description,
    goal: input.goal,
    daysPerWeek: input.daysPerWeek,
    items: input.items,
    builtinKey: input.key,
    createdAt: FIXED_TIME,
    updatedAt: FIXED_TIME,
  }
}

/**
 * Built-in programs. Every exercise id comes from the bundled library, and the
 * builder test asserts that, so a template can never point at a missing exercise.
 */
export const BUILTIN_ROUTINES: RoutineRecord[] = [
  build({
    key: 'ppl-push',
    name: 'Push — חזה, כתפיים, יד אחורית',
    description: 'יום דחיפה מתוך תוכנית Push Pull Legs בת 6 ימים. נפח גבוה, עצימות בינונית.',
    goal: 'hypertrophy',
    daysPerWeek: 6,
    items: [
      item('bb-bench-press', 4, 6, 8, 150),
      item('incline-db-press', 3, 8, 12, 90),
      item('ohp', 3, 6, 10, 120),
      item('lateral-raise', 3, 12, 15, 60),
      item('triceps-pushdown', 3, 10, 15, 60),
      item('overhead-extension', 3, 10, 12, 60),
    ],
  }),
  build({
    key: 'ppl-pull',
    name: 'Pull — גב, יד קדמית',
    description: 'יום משיכה מתוך תוכנית Push Pull Legs. דגש על גב רחב ועל אחיזה.',
    goal: 'hypertrophy',
    daysPerWeek: 6,
    items: [
      item('pull-up', 4, 5, 10, 150, 'אם צריך, הוסף משקל או עזרה'),
      item('barbell-row', 4, 6, 10, 120),
      item('lat-pulldown', 3, 10, 12, 90),
      item('face-pull', 3, 12, 20, 60),
      item('barbell-curl', 3, 8, 12, 60),
      item('hammer-curl', 3, 10, 12, 60),
    ],
  }),
  build({
    key: 'ppl-legs',
    name: 'Legs — רגליים',
    description: 'יום רגליים מתוך תוכנית Push Pull Legs. סקוואט, היפ האסטרינג ותאומים.',
    goal: 'hypertrophy',
    daysPerWeek: 6,
    items: [
      item('back-squat', 4, 5, 8, 180),
      item('romanian-deadlift', 3, 8, 10, 120),
      item('leg-press', 3, 10, 15, 90),
      item('leg-curl', 3, 10, 15, 60),
      item('standing-calf-raise', 4, 10, 15, 45),
      item('hanging-leg-raise', 3, 8, 12, 60),
    ],
  }),
  build({
    key: 'upper-lower',
    name: 'Upper / Lower — עליון',
    description: 'אימון פלג גוף עליון בתוכנית 4 ימים. איזון בין דחיפה למשיכה.',
    goal: 'strength',
    daysPerWeek: 4,
    items: [
      item('bb-bench-press', 4, 5, 8, 150),
      item('barbell-row', 4, 6, 8, 120),
      item('ohp', 3, 8, 10, 120),
      item('lat-pulldown', 3, 10, 12, 90),
      item('lateral-raise', 3, 12, 15, 60),
      item('skull-crusher', 3, 10, 12, 60),
      item('barbell-curl', 3, 10, 12, 60),
    ],
  }),
  build({
    key: 'lower-lower',
    name: 'Upper / Lower — תחתון',
    description: 'אימון פלג גוף תחתון בתוכנית 4 ימים. כוח ונפח לרגליים.',
    goal: 'strength',
    daysPerWeek: 4,
    items: [
      item('back-squat', 4, 5, 8, 180),
      item('hip-thrust', 4, 8, 12, 120),
      item('walking-lunge', 3, 10, 12, 90),
      item('leg-curl', 3, 10, 15, 60),
      item('seated-calf-raise', 4, 12, 20, 45),
      item('back-extension', 3, 12, 15, 60),
    ],
  }),
  build({
    key: 'full-body',
    name: 'Full Body — 3 ימים',
    description: 'תוכנית קלאסית של שלושה אימונים מלאים בשבוע, מתאימה למתחילים ומתקדמים בביניים.',
    goal: 'strength',
    daysPerWeek: 3,
    items: [
      item('back-squat', 4, 5, 8, 180),
      item('bb-bench-press', 4, 6, 8, 150),
      item('barbell-row', 4, 6, 10, 120),
      item('ohp', 3, 8, 10, 120),
      item('romanian-deadlift', 3, 8, 12, 90),
      item('plank', 3, 30, 60, 60, 'חזרות = שניות'),
    ],
  }),
  build({
    key: 'beginner-strength',
    name: 'מתחילים — כוח בסיסי',
    description: 'התחלה בטוחה: מכונות ומשקל גוף, שני סטים לכל תרגיל, שלושה אימונים בשבוע.',
    goal: 'strength',
    daysPerWeek: 3,
    items: [
      item('machine-chest-press', 3, 10, 12, 90),
      item('lat-pulldown', 3, 10, 12, 90),
      item('leg-press', 3, 10, 15, 90),
      item('db-shoulder-press', 2, 10, 12, 60),
      item('leg-curl', 2, 12, 15, 60),
      item('plank', 3, 20, 40, 45),
    ],
  }),
  build({
    key: 'home-bodyweight',
    name: 'אימון בית — משקל גוף',
    description: 'בלי ציוד כמעט: אימון מלא בבית, 4 אימונים בשבוע.',
    goal: 'endurance',
    daysPerWeek: 4,
    items: [
      item('push-up', 4, 8, 20, 60),
      item('bodyweight-squat', 4, 15, 25, 60),
      item('glute-bridge', 3, 12, 20, 45),
      item('reverse-lunge', 3, 10, 14, 60),
      item('plank', 3, 30, 60, 45),
      item('dead-bug', 3, 8, 12, 45),
    ],
  }),
  build({
    key: 'calisthenics',
    name: 'קליסטניקס — מתחילה',
    description: 'בסיס קליסטניקס בבית או בפארק: משיכות, דחיפות ורגליים, 3 פעמים בשבוע.',
    goal: 'hypertrophy',
    daysPerWeek: 3,
    items: [
      item('pull-up', 4, 3, 8, 120, 'אם צריך, השתמש בעזרה'),
      item('push-up', 4, 8, 15, 90),
      item('bulgarian-split-squat', 3, 8, 12, 90),
      item('inverted-row', 3, 8, 12, 90),
      item('pike-push-up', 3, 6, 12, 60),
      item('hollow-body-hold', 3, 20, 45, 45),
    ],
  }),
  build({
    key: 'weighted-calisthenics',
    name: 'קליסטניקס עם משקל',
    description: 'למי שכבר שולט במשיכות ובדחיפות: הוספת משקל חיצוני, 4 פעמים בשבוע.',
    goal: 'strength',
    daysPerWeek: 4,
    items: [
      item('weighted-dip', 4, 5, 8, 150),
      item('pull-up', 4, 5, 8, 150),
      item('handstand-push-up', 3, 3, 8, 120),
      item('front-squat', 3, 6, 10, 150),
      item('nordic-curl', 3, 4, 8, 90),
      item('hanging-leg-raise', 3, 8, 12, 60),
    ],
  }),
  build({
    key: 'dumbbell-only',
    name: 'רק משקולות יד',
    description: 'תוכנית מלאה עם זוג משקולות יד בלבד — בבית או בחדר כושר.',
    goal: 'hypertrophy',
    daysPerWeek: 3,
    items: [
      item('db-bench-press', 4, 8, 12, 90),
      item('db-row', 4, 8, 12, 90),
      item('db-shoulder-press', 3, 8, 12, 90),
      item('goblet-squat', 4, 10, 15, 90),
      item('romanian-deadlift', 3, 10, 12, 90),
      item('db-curl', 3, 10, 15, 60),
      item('overhead-extension', 3, 10, 15, 60),
    ],
  }),
  build({
    key: 'boxing-conditioning',
    name: 'אגרוף וכושר',
    description: 'אימון אגרוף עם שק וחבל קפיצה, בלי חדר כושר. שלב טיימר סבבים.',
    goal: 'endurance',
    daysPerWeek: 3,
    items: [
      item('jump-rope', 3, 60, 180, 45, 'חזרות = שניות עבודה'),
      item('battle-ropes', 3, 20, 40, 40),
      item('high-knees', 3, 30, 60, 40),
      item('plank', 3, 30, 60, 45),
      item('burpee', 3, 8, 15, 60),
    ],
  }),
]

export const TEMPLATE_COUNT = BUILTIN_ROUTINES.length

export function findTemplate(key: string): RoutineRecord | undefined {
  return BUILTIN_ROUTINES.find((routine) => routine.builtinKey === key)
}
