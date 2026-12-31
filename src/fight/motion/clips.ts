/**
 * Original motion data for the provisional practice model. Pure numbers, no rendering code.
 * Authored for an orthodox stance in lead/rear terms (lead = +X side, facing +Z, metres).
 * Southpaw is produced by mirroring, so labels, audio and limbs always agree.
 * Each clip routes through the shared guard pose at start and end.
 */

export type V3 = [number, number, number]
export type KeyPhase = 'setup' | 'initiation' | 'extension' | 'retraction' | 'reset'

export interface Pose {
  pelvis: V3
  pelvisYaw: number
  chestYaw: number
  /** Spine pitch forward (+) and roll toward lead side (+), degrees. */
  lean: [number, number]
  /** Head pitch (+ chin down) and yaw relative to chest, degrees. */
  head: [number, number]
  leadHand: V3
  rearHand: V3
  /** Elbow pole directions (world), used by the arm IK. */
  leadElbow: V3
  rearElbow: V3
  /** Forearm roll in degrees: 0 = knuckles up at guard, 90 = palm down (straight punch). */
  leadFist: number
  rearFist: number
  leadFoot: V3
  rearFoot: V3
  leadFootYaw: number
  rearFootYaw: number
  /** Heel lift in degrees. */
  leadHeel: number
  rearHeel: number
  /** Optional knee pole override for kicks/checks. */
  leadKnee: V3
  rearKnee: V3
}

export interface Key {
  t: number
  phase?: KeyPhase
  cue?: string
  pose: Pose
}

export interface Clip {
  id: string
  label: string
  keys: Key[]
  /** Which side's foot must stay planted during which time windows (for validation). */
  planted: { foot: 'lead' | 'rear'; from: number; to: number }[]
}

export const GUARD: Pose = {
  pelvis: [-0.02, 0.93, 0],
  pelvisYaw: -35,
  chestYaw: 0,
  lean: [8, 0],
  head: [8, 33],
  leadHand: [0.07, 1.45, 0.33],
  rearHand: [-0.1, 1.45, 0.22],
  leadElbow: [0.35, -1, 0.15],
  rearElbow: [-0.35, -1, 0.1],
  leadFist: 10,
  rearFist: 10,
  leadFoot: [0.13, 0.075, 0.24],
  rearFoot: [-0.17, 0.075, -0.22],
  leadFootYaw: -20,
  rearFootYaw: -45,
  leadHeel: 0,
  rearHeel: 14,
  leadKnee: [0.2, 0, 1],
  rearKnee: [-0.1, 0, 1],
}

type Patch = Partial<Pose>

function p(patch: Patch = {}, base: Pose = GUARD): Pose {
  return { ...base, ...patch }
}

function add(a: V3, b: V3): V3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}

/** Moves the whole upper body (pelvis + hands) by an offset; feet stay planted. */
function shift(d: V3, patch: Patch = {}, base: Pose = GUARD): Pose {
  return p(
    {
      pelvis: add(base.pelvis, d),
      leadHand: add(base.leadHand, d),
      rearHand: add(base.rearHand, d),
      ...patch,
    },
    base,
  )
}

/** Moves the whole fighter, feet included (end state of a step). */
function moveAll(d: V3, patch: Patch = {}, base: Pose = GUARD): Pose {
  const flat: V3 = [d[0], 0, d[2]]
  return p(
    {
      pelvis: add(base.pelvis, flat),
      leadHand: add(base.leadHand, flat),
      rearHand: add(base.rearHand, flat),
      leadFoot: add(base.leadFoot, flat),
      rearFoot: add(base.rearFoot, flat),
      ...patch,
    },
    base,
  )
}

const SETUP = 'הכפפות על הלחיים, ברכיים רכות, משקל מאוזן.'
const RESET = 'חזרה לגארד ולעמידה מאוזנת.'

const k = (t: number, pose: Pose, phase?: KeyPhase, cue?: string): Key => ({ t, pose, phase, cue })

export const CLIPS: Clip[] = [
  {
    id: 'guard',
    label: 'גארד ועמידה',
    keys: [
      k(0, GUARD, 'setup', SETUP),
      k(1, shift([0, -0.012, 0], { head: [9, 33] }), 'initiation', 'נשימה רגועה: הגוף זז מעט, הכפפות נשארות.'),
      k(2, GUARD, 'reset', RESET),
    ],
    planted: [
      { foot: 'lead', from: 0, to: 2 },
      { foot: 'rear', from: 0, to: 2 },
    ],
  },
  {
    id: 'jab',
    label: 'ג׳אב',
    keys: [
      k(0, GUARD, 'setup', SETUP),
      k(0.12, shift([0, -0.005, 0.015], { leadHand: [0.07, 1.48, 0.36], leadFist: 30 }), 'initiation', 'היד יוצאת ישר מהלחי, המרפק לא נפתח הצידה.'),
      k(
        0.28,
        shift([0, -0.01, 0.03], {
          pelvisYaw: -42,
          chestYaw: -6,
          head: [12, 44],
          leadHand: [0.03, 1.48, 0.7],
          leadFist: 88,
          leadElbow: [0.6, -0.7, 0],
        }),
        'extension',
        'הכתף הקדמית עולה לכסות את הסנטר. היד האחורית נשארת על הלחי.',
      ),
      k(0.44, shift([0, -0.005, 0.015], { leadHand: [0.07, 1.48, 0.42], leadFist: 40 }), 'retraction', 'היד חוזרת באותו קו, מהר כמו שיצאה.'),
      k(0.7, GUARD, 'reset', RESET),
    ],
    planted: [
      { foot: 'lead', from: 0, to: 0.7 },
      { foot: 'rear', from: 0, to: 0.7 },
    ],
  },
  {
    id: 'cross',
    label: 'קרוס',
    keys: [
      k(0, GUARD, 'setup', SETUP),
      k(0.14, shift([0.01, -0.01, 0.02], { pelvisYaw: -22, rearHeel: 28, rearFootYaw: -30, rearHand: [-0.04, 1.48, 0.3], rearFist: 35 }), 'initiation', 'כף הרגל האחורית והירך מסתובבות קדימה.'),
      k(
        0.32,
        shift([0.03, -0.015, 0.05], {
          pelvisYaw: -4,
          chestYaw: 4,
          head: [10, 6],
          rearHand: [0.02, 1.48, 0.71],
          rearFist: 88,
          rearElbow: [-0.6, -0.7, 0],
          rearHeel: 38,
          rearFootYaw: -12,
        }),
        'extension',
        'הכתף האחורית מגיעה קדימה, הראש מעל הברך הקדמית, היד הקדמית על הלחי.',
      ),
      k(0.5, shift([0.01, -0.01, 0.02], { pelvisYaw: -22, rearHeel: 26, rearFootYaw: -30, rearHand: [-0.05, 1.48, 0.34], rearFist: 40 }), 'retraction', 'היד חוזרת באותו קו והירכיים חוזרות לעמידה.'),
      k(0.78, GUARD, 'reset', RESET),
    ],
    planted: [
      { foot: 'lead', from: 0, to: 0.78 },
      { foot: 'rear', from: 0, to: 0.78 },
    ],
  },
  {
    id: 'lead-hook',
    label: 'הוק קדמי',
    keys: [
      k(0, GUARD, 'setup', SETUP),
      k(0.14, shift([0.01, -0.02, 0], { pelvisYaw: -40, leadHand: [0.2, 1.45, 0.3], leadElbow: [1, 0.2, -0.2], leadFist: 0 }), 'initiation', 'המרפק עולה לגובה הכתף, הזרוע כמעט מקבילה לרצפה.'),
      k(
        0.3,
        shift([-0.01, -0.02, 0.01], {
          pelvisYaw: -8,
          chestYaw: 6,
          head: [10, 10],
          leadHand: [-0.06, 1.44, 0.44],
          leadElbow: [1, 0.35, 0.1],
          leadFist: 0,
          leadFootYaw: -55,
          leadHeel: 10,
        }),
        'extension',
        'הסיבוב מגיע מכף הרגל הקדמית והירך, לא מהזרוע לבד.',
      ),
      k(0.48, shift([0, -0.015, 0], { pelvisYaw: -28, leadHand: [0.12, 1.47, 0.32], leadFootYaw: -30 }), 'retraction', 'תנועה קצרה, היד חוזרת ללחי.'),
      k(0.76, GUARD, 'reset', RESET),
    ],
    planted: [
      { foot: 'lead', from: 0, to: 0.76 },
      { foot: 'rear', from: 0, to: 0.76 },
    ],
  },
  {
    id: 'rear-hook',
    label: 'הוק אחורי',
    keys: [
      k(0, GUARD, 'setup', SETUP),
      k(0.16, shift([0.01, -0.02, 0.01], { pelvisYaw: -20, rearHand: [-0.2, 1.45, 0.2], rearElbow: [-1, 0.2, -0.2], rearFist: 0, rearHeel: 25 }), 'initiation', 'הרגל האחורית והירך מתחילות להסתובב.'),
      k(
        0.34,
        shift([0.03, -0.02, 0.03], {
          pelvisYaw: 8,
          chestYaw: 8,
          head: [10, -4],
          rearHand: [0.1, 1.44, 0.48],
          rearElbow: [-1, 0.35, 0.1],
          rearFist: 0,
          rearHeel: 35,
          rearFootYaw: -10,
        }),
        'extension',
        'המרפק בגובה הכתף, הכפפה הקדמית צמודה ללחי.',
      ),
      k(0.52, shift([0.01, -0.015, 0.01], { pelvisYaw: -18, rearHand: [-0.1, 1.47, 0.22], rearHeel: 22 }), 'retraction', 'חזרה מיידית לגארד.'),
      k(0.8, GUARD, 'reset', RESET),
    ],
    planted: [
      { foot: 'lead', from: 0, to: 0.8 },
      { foot: 'rear', from: 0, to: 0.8 },
    ],
  },
  {
    id: 'lead-uppercut',
    label: 'אפרקאט קדמי',
    keys: [
      k(0, GUARD, 'setup', SETUP),
      k(0.16, shift([0.01, -0.05, 0], { pelvisYaw: -40, lean: [10, 6], leadHand: [0.1, 1.32, 0.28], leadElbow: [0.3, -1, 0], leadFist: -70 }), 'initiation', 'ירידה קטנה בברכיים, היד לא יורדת לפני המכה.'),
      k(0.32, shift([0, -0.01, 0.02], { pelvisYaw: -20, lean: [6, -2], leadHand: [0.02, 1.5, 0.42], leadElbow: [0.2, -1, -0.2], leadFist: -80 }), 'extension', 'הכפפה עולה קצר, כף היד פונה אליך.'),
      k(0.5, shift([0, -0.01, 0]), 'retraction', 'חזרה לגארד.'),
      k(0.74, GUARD, 'reset', RESET),
    ],
    planted: [
      { foot: 'lead', from: 0, to: 0.74 },
      { foot: 'rear', from: 0, to: 0.74 },
    ],
  },
  {
    id: 'rear-uppercut',
    label: 'אפרקאט אחורי',
    keys: [
      k(0, GUARD, 'setup', SETUP),
      k(0.16, shift([0, -0.05, 0], { pelvisYaw: -38, lean: [10, -4], rearHand: [-0.08, 1.32, 0.18], rearElbow: [-0.3, -1, 0], rearFist: -70, rearHeel: 22 }), 'initiation', 'הירך האחורית מתחילה להסתובב.'),
      k(0.34, shift([0.02, -0.01, 0.03], { pelvisYaw: -12, lean: [6, 2], rearHand: [0.0, 1.5, 0.4], rearElbow: [-0.2, -1, -0.2], rearFist: -80, rearHeel: 32, rearFootYaw: -25 }), 'extension', 'הראש נשאר מעל מרכז הרגליים.'),
      k(0.52, shift([0, -0.01, 0]), 'retraction', 'חזרה לגארד.'),
      k(0.78, GUARD, 'reset', RESET),
    ],
    planted: [
      { foot: 'lead', from: 0, to: 0.78 },
      { foot: 'rear', from: 0, to: 0.78 },
    ],
  },
  {
    id: 'step-back',
    label: 'צעד אחורה',
    keys: [
      k(0, GUARD, 'setup', SETUP),
      k(0.22, p({ rearFoot: [-0.17, 0.11, -0.34], pelvis: [-0.02, 0.92, -0.05] }), 'initiation', 'הרגל האחורית זזה ראשונה, צעד קצר.'),
      k(0.38, p({ rearFoot: [-0.17, 0.075, -0.42], pelvis: [-0.02, 0.92, -0.11], leadHand: add(GUARD.leadHand, [0, -0.01, -0.1]), rearHand: add(GUARD.rearHand, [0, -0.01, -0.1]) }), 'extension', 'הרגל האחורית נוחתת, הגארד למעלה והמבט קדימה.'),
      k(0.58, moveAll([0, 0, -0.1], { leadFoot: [0.13, 0.105, 0.08], rearFoot: [-0.17, 0.075, -0.42], pelvis: [-0.02, 0.925, -0.18] }), 'retraction', 'הרגל הקדמית נגררת אחריה לאותו מרחק.'),
      k(0.82, moveAll([0, 0, -0.2]), 'reset', 'אותו רוחב עמידה כמו בהתחלה.'),
    ],
    planted: [
      { foot: 'lead', from: 0, to: 0.38 },
      { foot: 'rear', from: 0.38, to: 0.82 },
    ],
  },
  {
    id: 'step-forward',
    label: 'צעד קדימה',
    keys: [
      k(0, GUARD, 'setup', SETUP),
      k(0.22, p({ leadFoot: [0.13, 0.11, 0.33], pelvis: [-0.02, 0.92, 0.05] }), 'initiation', 'הרגל הקדמית זזה ראשונה, צעד קטן.'),
      k(0.38, p({ leadFoot: [0.13, 0.075, 0.42], pelvis: [-0.02, 0.92, 0.1], leadHand: add(GUARD.leadHand, [0, -0.01, 0.1]), rearHand: add(GUARD.rearHand, [0, -0.01, 0.1]) }), 'extension', 'הרגל הקדמית נוחתת בשליטה.'),
      k(0.58, moveAll([0, 0, 0.1], { rearFoot: [-0.17, 0.105, -0.06], leadFoot: [0.13, 0.075, 0.42], pelvis: [-0.02, 0.925, 0.16] }), 'retraction', 'הרגל האחורית מגיעה אחריה.'),
      k(0.82, moveAll([0, 0, 0.18]), 'reset', 'אותו רוחב עמידה.'),
    ],
    planted: [
      { foot: 'rear', from: 0, to: 0.38 },
      { foot: 'lead', from: 0.38, to: 0.82 },
    ],
  },
  {
    id: 'step-lead-side',
    label: 'צעד לצד הקדמי',
    keys: [
      k(0, GUARD, 'setup', SETUP),
      k(0.22, p({ leadFoot: [0.24, 0.11, 0.24], pelvis: [0.03, 0.92, 0] }), 'initiation', 'הרגל הקדמית זזה ראשונה לצד שלה.'),
      k(0.38, p({ leadFoot: [0.31, 0.075, 0.24], pelvis: [0.06, 0.92, 0], leadHand: add(GUARD.leadHand, [0.08, -0.01, 0]), rearHand: add(GUARD.rearHand, [0.08, -0.01, 0]) }), 'extension', 'נחיתה בשליטה, הגארד למעלה.'),
      k(0.58, moveAll([0.18, 0, 0], { rearFoot: [-0.06, 0.105, -0.22], pelvis: [0.12, 0.925, 0] }), 'retraction', 'הרגל האחורית מגיעה בלי להצטלב.'),
      k(0.82, moveAll([0.18, 0, 0]), 'reset', 'אותו רוחב עמידה.'),
    ],
    planted: [
      { foot: 'rear', from: 0, to: 0.38 },
      { foot: 'lead', from: 0.38, to: 0.82 },
    ],
  },
  {
    id: 'slip-rear',
    label: 'סליפ לצד האחורי',
    keys: [
      k(0, GUARD, 'setup', SETUP),
      k(0.14, shift([-0.03, -0.02, 0], { lean: [9, -4], chestYaw: -4 }), 'initiation', 'הברכיים מתכופפות מעט.'),
      k(0.3, shift([-0.07, -0.045, 0.01], { lean: [10, -9], chestYaw: -10, head: [9, 38] }), 'extension', 'הראש זז כמה סנטימטרים מקו המרכז, הגב לא מתקפל.'),
      k(0.48, shift([-0.03, -0.02, 0], { lean: [9, -4] }), 'retraction', 'חזרה למרכז.'),
      k(0.7, GUARD, 'reset', RESET),
    ],
    planted: [
      { foot: 'lead', from: 0, to: 0.7 },
      { foot: 'rear', from: 0, to: 0.7 },
    ],
  },
  {
    id: 'slip-lead',
    label: 'סליפ לצד הקדמי',
    keys: [
      k(0, GUARD, 'setup', SETUP),
      k(0.14, shift([0.03, -0.02, 0.01], { lean: [9, 4] }), 'initiation', 'סיבוב כתפיים קטן לצד הקדמי.'),
      k(0.3, shift([0.07, -0.045, 0.02], { lean: [10, 9], chestYaw: 6, head: [9, 28] }), 'extension', 'הראש נשאר בתוך שטח הרגליים.'),
      k(0.48, shift([0.03, -0.02, 0.01], { lean: [9, 4] }), 'retraction', 'חזרה למרכז.'),
      k(0.7, GUARD, 'reset', RESET),
    ],
    planted: [
      { foot: 'lead', from: 0, to: 0.7 },
      { foot: 'rear', from: 0, to: 0.7 },
    ],
  },
  {
    id: 'pull-back',
    label: 'משיכה לאחור',
    keys: [
      k(0, GUARD, 'setup', SETUP),
      k(0.16, shift([-0.01, -0.01, -0.04], { lean: [3, 0] }), 'initiation', 'המשקל עובר מעט לרגל האחורית.'),
      k(0.32, shift([-0.02, -0.015, -0.08], { lean: [-3, 0], head: [12, 33] }), 'extension', 'הראש זז אחורה מעט, הסנטר למטה.'),
      k(0.5, shift([-0.01, -0.01, -0.03], { lean: [4, 0] }), 'retraction', 'חזרה למרכז.'),
      k(0.72, GUARD, 'reset', RESET),
    ],
    planted: [
      { foot: 'lead', from: 0, to: 0.72 },
      { foot: 'rear', from: 0, to: 0.72 },
    ],
  },
  {
    id: 'parry',
    label: 'פארי',
    keys: [
      k(0, GUARD, 'setup', SETUP),
      k(0.12, p({ rearHand: [-0.05, 1.46, 0.3], rearFist: 40 }), 'initiation', 'מחכים שהמכה תגיע קרוב לפנים.'),
      k(0.24, p({ rearHand: [0.05, 1.47, 0.33], rearFist: 70, rearElbow: [-0.6, -1, 0] }), 'extension', 'הסטה קצרה הצידה, לא הושטה קדימה.'),
      k(0.4, GUARD, 'reset', 'היד חוזרת מיד ללחי.'),
    ],
    planted: [
      { foot: 'lead', from: 0, to: 0.4 },
      { foot: 'rear', from: 0, to: 0.4 },
    ],
  },
  {
    id: 'cover',
    label: 'חסימה גבוהה',
    keys: [
      k(0, GUARD, 'setup', SETUP),
      k(0.18, shift([0, -0.02, 0], { head: [16, 33], leadHand: [0.08, 1.5, 0.27], rearHand: [-0.13, 1.5, 0.2], leadElbow: [0.1, -1, 0.3], rearElbow: [-0.1, -1, 0.3] }), 'extension', 'הכפפות צמודות לראש, מרפקים צמודים, המבט קדימה.'),
      k(0.5, shift([0, -0.02, 0], { head: [16, 33], leadHand: [0.08, 1.5, 0.27], rearHand: [-0.13, 1.5, 0.2], leadElbow: [0.1, -1, 0.3], rearElbow: [-0.1, -1, 0.3] }), 'retraction', 'מחזיקים רגע קצר.'),
      k(0.7, GUARD, 'reset', 'פתיחה חזרה לגארד רגיל.'),
    ],
    planted: [
      { foot: 'lead', from: 0, to: 0.7 },
      { foot: 'rear', from: 0, to: 0.7 },
    ],
  },
  {
    id: 'roll',
    label: 'רול רדוד',
    keys: [
      k(0, GUARD, 'setup', SETUP),
      k(0.2, shift([0.05, -0.07, 0.01], { lean: [12, 8] }), 'initiation', 'ירידה דרך הברכיים, לא כיפוף גב.'),
      k(0.4, shift([0, -0.1, 0.01], { lean: [13, 0] }), 'extension', 'תנועת U רדודה מתחת לקו המכה.'),
      k(0.6, shift([-0.05, -0.07, 0.01], { lean: [12, -8] }), 'retraction', 'עלייה בצד השני.'),
      k(0.85, GUARD, 'reset', 'עמידה מלאה וגארד.'),
    ],
    planted: [
      { foot: 'lead', from: 0, to: 0.85 },
      { foot: 'rear', from: 0, to: 0.85 },
    ],
  },
  {
    id: 'pivot',
    label: 'פיבוט',
    keys: [
      k(0, GUARD, 'setup', SETUP),
      k(0.25, p({ pelvisYaw: -55, rearFoot: [-0.06, 0.1, -0.3], rearFootYaw: -70, leadHeel: 8, pelvis: [0.02, 0.92, 0.01], head: [8, 45], leadHand: add(GUARD.leadHand, [0.05, 0, -0.06]), rearHand: add(GUARD.rearHand, [0.08, 0, -0.08]) }), 'initiation', 'המשקל על כרית כף הרגל הקדמית.'),
      k(0.5, p({ pelvisYaw: -80, chestYaw: 0, head: [8, 40], rearFoot: [0.08, 0.075, -0.3], rearFootYaw: -100, leadFootYaw: -55, pelvis: [0.05, 0.93, 0.02], leadHand: add(GUARD.leadHand, [0.1, 0, -0.12]), rearHand: add(GUARD.rearHand, [0.13, 0, -0.15]) }), 'extension', 'הרגל האחורית מסתובבת בקשת סביב הרגל הקדמית.'),
      k(0.8, p({ pelvisYaw: -80, head: [8, 40], rearFoot: [0.08, 0.075, -0.3], rearFootYaw: -100, leadFootYaw: -55, pelvis: [0.05, 0.93, 0.02], leadHand: add(GUARD.leadHand, [0.1, 0, -0.12]), rearHand: add(GUARD.rearHand, [0.13, 0, -0.15]) }), 'reset', 'פונים לכיוון החדש בעמידה מלאה.'),
    ],
    planted: [{ foot: 'lead', from: 0, to: 0.8 }],
  },
  {
    id: 'angle-exit',
    label: 'יציאה בזווית',
    keys: [
      k(0, GUARD, 'setup', SETUP),
      k(0.25, p({ rearFoot: [-0.21, 0.11, -0.36], pelvis: [-0.04, 0.92, -0.06] }), 'initiation', 'צעד קטן אחורה.'),
      k(0.42, p({ rearFoot: [-0.25, 0.075, -0.4], pelvis: [-0.06, 0.92, -0.1], leadHand: add(GUARD.leadHand, [-0.04, -0.01, -0.1]), rearHand: add(GUARD.rearHand, [-0.04, -0.01, -0.1]) }), 'extension', 'ומיד הצידה — שוברים את הקו.'),
      k(0.62, moveAll([-0.08, 0, -0.18], { leadFoot: [0.08, 0.105, 0.12], rearFoot: [-0.25, 0.075, -0.4], pelvis: [-0.09, 0.925, -0.15], pelvisYaw: -28, head: [8, 27] }), 'retraction', 'הרגל הקדמית מגיעה אחריה.'),
      k(0.88, moveAll([-0.08, 0, -0.18], { pelvisYaw: -25, head: [8, 25] }), 'reset', 'עמידה מלאה מחוץ לקו ההתחלה, פונים למרכז.'),
    ],
    planted: [
      { foot: 'lead', from: 0, to: 0.42 },
      { foot: 'rear', from: 0.42, to: 0.88 },
    ],
  },
  {
    id: 'check',
    label: 'צ׳ק בצל',
    keys: [
      k(0, GUARD, 'setup', SETUP),
      k(0.25, shift([-0.06, 0, -0.04], { lean: [2, -6], rearHeel: 0, rearFootYaw: -40 }), 'initiation', 'המשקל עובר לרגל האחורית.'),
      k(0.5, shift([-0.08, 0.01, -0.05], { lean: [0, -8], leadFoot: [0.2, 0.4, 0.26], leadFootYaw: 10, leadKnee: [0.8, 0.2, 1], rearHeel: 0, head: [6, 33] }), 'extension', 'הברך הקדמית עולה לגובה נוח, מעט החוצה. הגו זקוף.'),
      k(0.8, shift([-0.06, 0, -0.04], { lean: [2, -6], rearHeel: 0 }), 'retraction', 'הרגל יורדת בשליטה.'),
      k(1.05, GUARD, 'reset', 'עמידה מלאה ומאוזנת.'),
    ],
    planted: [{ foot: 'rear', from: 0, to: 1.05 }],
  },
]

export const CLIP_BY_ID: ReadonlyMap<string, Clip> = new Map(CLIPS.map((c) => [c.id, c]))

export function clipDuration(clip: Clip): number {
  return clip.keys[clip.keys.length - 1]?.t ?? 0
}

const lerp = (a: number, b: number, u: number) => a + (b - a) * u
const lerp3 = (a: V3, b: V3, u: number): V3 => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)]

function blend(a: Pose, b: Pose, u: number): Pose {
  return {
    pelvis: lerp3(a.pelvis, b.pelvis, u),
    pelvisYaw: lerp(a.pelvisYaw, b.pelvisYaw, u),
    chestYaw: lerp(a.chestYaw, b.chestYaw, u),
    lean: [lerp(a.lean[0], b.lean[0], u), lerp(a.lean[1], b.lean[1], u)],
    head: [lerp(a.head[0], b.head[0], u), lerp(a.head[1], b.head[1], u)],
    leadHand: lerp3(a.leadHand, b.leadHand, u),
    rearHand: lerp3(a.rearHand, b.rearHand, u),
    leadElbow: lerp3(a.leadElbow, b.leadElbow, u),
    rearElbow: lerp3(a.rearElbow, b.rearElbow, u),
    leadFist: lerp(a.leadFist, b.leadFist, u),
    rearFist: lerp(a.rearFist, b.rearFist, u),
    leadFoot: lerp3(a.leadFoot, b.leadFoot, u),
    rearFoot: lerp3(a.rearFoot, b.rearFoot, u),
    leadFootYaw: lerp(a.leadFootYaw, b.leadFootYaw, u),
    rearFootYaw: lerp(a.rearFootYaw, b.rearFootYaw, u),
    leadHeel: lerp(a.leadHeel, b.leadHeel, u),
    rearHeel: lerp(a.rearHeel, b.rearHeel, u),
    leadKnee: lerp3(a.leadKnee, b.leadKnee, u),
    rearKnee: lerp3(a.rearKnee, b.rearKnee, u),
  }
}

/** Smooth (zero-velocity at keys) interpolation: no teleporting between key poses. */
export function samplePose(clip: Clip, t: number): Pose {
  const keys = clip.keys
  const first = keys[0] as Key
  if (t <= first.t) return first.pose
  for (let i = 1; i < keys.length; i += 1) {
    const b = keys[i] as Key
    if (t <= b.t) {
      const a = keys[i - 1] as Key
      const u = (t - a.t) / (b.t - a.t)
      return blend(a.pose, b.pose, u * u * (3 - 2 * u))
    }
  }
  return (keys[keys.length - 1] as Key).pose
}

const mx = (v: V3): V3 => [-v[0], v[1], v[2]]

/** Southpaw mirror: X flips, yaws/rolls invert. Lead/rear roles stay the same. */
export function mirrorPose(pose: Pose): Pose {
  return {
    ...pose,
    pelvis: mx(pose.pelvis),
    pelvisYaw: -pose.pelvisYaw,
    chestYaw: -pose.chestYaw,
    lean: [pose.lean[0], -pose.lean[1]],
    head: [pose.head[0], -pose.head[1]],
    leadHand: mx(pose.leadHand),
    rearHand: mx(pose.rearHand),
    leadElbow: mx(pose.leadElbow),
    rearElbow: mx(pose.rearElbow),
    leadFist: -pose.leadFist,
    rearFist: -pose.rearFist,
    leadFoot: mx(pose.leadFoot),
    rearFoot: mx(pose.rearFoot),
    leadFootYaw: -pose.leadFootYaw,
    rearFootYaw: -pose.rearFootYaw,
    leadKnee: mx(pose.leadKnee),
    rearKnee: mx(pose.rearKnee),
  }
}

export function keyTimes(clip: Clip): number[] {
  return clip.keys.map((key) => key.t)
}
