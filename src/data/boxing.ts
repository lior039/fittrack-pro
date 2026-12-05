import type { LoadMode } from '../db/types'

export interface Drill {
  id: string
  name: string
  nameEn: string
  focus: 'technique' | 'power' | 'footwork' | 'defense' | 'conditioning'
  description: string
  descriptionEn: string
}

/** Boxing drills used by the bag/technique panel. Text only, no media assets. */
export const BOXING_DRILLS: Drill[] = [
  {
    id: 'jab-only',
    name: 'ג׳אב בלבד',
    nameEn: 'Jab only',
    focus: 'technique',
    description: 'סבב שלם של ג׳אבים בלבד. דגש על חזרה מהירה למגן ועל צעד קדימה קטן.',
    descriptionEn: 'A full round of jabs only. Focus on snapping back to guard and a small step forward.',
  },
  {
    id: 'one-two',
    name: 'אחת-שתיים',
    nameEn: 'One-two',
    focus: 'technique',
    description: 'ג׳אב וישר. סובב את הירך ביד האחורית והחזר מיד למגן.',
    descriptionEn: 'Jab and cross. Rotate the rear hip and return to guard immediately.',
  },
  {
    id: 'three-punch',
    name: 'שלוש אגרופים',
    nameEn: 'Three-punch combo',
    focus: 'technique',
    description: 'ג׳אב, ישר, וו שמאל. שמור על מרחק ועל נשיפה בכל מכה.',
    descriptionEn: 'Jab, cross, left hook. Keep your range and exhale on every punch.',
  },
  {
    id: 'body-head',
    name: 'גוף וראש',
    nameEn: 'Body-head',
    focus: 'power',
    description: 'וו לגוף ואז וו לראש. כופף ברכיים במקום להתכופף בגב.',
    descriptionEn: 'Hook to the body then hook to the head. Bend the knees instead of the back.',
  },
  {
    id: 'slip-roll',
    name: 'התחמקות וגלגול',
    nameEn: 'Slip and roll',
    focus: 'defense',
    description: 'התחמקות ימינה ושמאלה בין מכות, ואז גלגול מתחת לוו.',
    descriptionEn: 'Slip right and left between punches, then roll under the hook.',
  },
  {
    id: 'pivot',
    name: 'פיבוט',
    nameEn: 'Pivot',
    focus: 'footwork',
    description: 'צעד pivot של 45 מעלות מהמכה, שמור על משקל ברגליים.',
    descriptionEn: 'Pivot 45 degrees off the punch while keeping your weight balanced.',
  },
  {
    id: 'freestyle',
    name: 'קומבינציות חופשיות',
    nameEn: 'Freestyle combinations',
    focus: 'conditioning',
    description: 'בחר קומבינציות של 2–4 מכות וחזור עליהן ברצף לאורך הסבב.',
    descriptionEn: 'Pick 2–4 punch combinations and repeat them through the round.',
  },
]

export const FOCUS_LABELS: Record<Drill['focus'], { he: string; en: string }> = {
  technique: { he: 'טכניקה', en: 'Technique' },
  power: { he: 'כוח', en: 'Power' },
  footwork: { he: 'עבודת רגליים', en: 'Footwork' },
  defense: { he: 'הגנה', en: 'Defense' },
  conditioning: { he: 'כושר', en: 'Conditioning' },
}

export const DEFAULT_BAG_MODE: LoadMode = 'timed'
