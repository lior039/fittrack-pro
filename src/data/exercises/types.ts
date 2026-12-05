import type { LoadMode } from '../../db/types'

export type Muscle =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'abs'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'calves'

export type Equipment =
  | 'barbell'
  | 'dumbbell'
  | 'machine'
  | 'cable'
  | 'bodyweight'
  | 'bands'
  | 'kettlebell'
  | 'other'

export type ExerciseCategory = 'strength' | 'hypertrophy' | 'calisthenics' | 'cardio' | 'mobility'
export type Difficulty = 'beginner' | 'intermediate' | 'advanced'

export interface Exercise {
  id: string
  name: string
  nameEn: string
  aliases: string[]
  primaryMuscle: Muscle
  secondaryMuscles: Muscle[]
  equipment: Equipment
  category: ExerciseCategory
  difficulty: Difficulty
  location: 'gym' | 'home' | 'both'
  mode: LoadMode
  setup: string
  execution: string
  mistakes: string
  safety: string
  alternatives: string[]
  source: string
}

/** Compact authoring shape; the mapper fills documented defaults. */
export interface RawExercise {
  id: string
  he: string
  en: string
  al?: string[]
  m: Muscle
  s?: Muscle[]
  eq: Equipment
  c?: ExerciseCategory
  d?: Difficulty
  loc?: 'gym' | 'home' | 'both'
  mode?: LoadMode
  setup: string
  exec: string
  mis: string
  safe: string
  alt?: string[]
  src?: string
}

export const MUSCLES: { id: Muscle; he: string; en: string }[] = [
  { id: 'chest', he: 'חזה', en: 'Chest' },
  { id: 'back', he: 'גב', en: 'Back' },
  { id: 'shoulders', he: 'כתפיים', en: 'Shoulders' },
  { id: 'biceps', he: 'יד קדמית', en: 'Biceps' },
  { id: 'triceps', he: 'יד אחורית', en: 'Triceps' },
  { id: 'forearms', he: 'אמות', en: 'Forearms' },
  { id: 'abs', he: 'בטן', en: 'Abs' },
  { id: 'quads', he: 'ארבע ראשי', en: 'Quadriceps' },
  { id: 'hamstrings', he: 'ירך אחורית', en: 'Hamstrings' },
  { id: 'glutes', he: 'עכוז', en: 'Glutes' },
  { id: 'calves', he: 'תאומים', en: 'Calves' },
]

export const EQUIPMENT: { id: Equipment; he: string; en: string }[] = [
  { id: 'barbell', he: 'מוט', en: 'Barbell' },
  { id: 'dumbbell', he: 'משקולות יד', en: 'Dumbbell' },
  { id: 'machine', he: 'מכונה', en: 'Machine' },
  { id: 'cable', he: 'כבלים', en: 'Cable' },
  { id: 'bodyweight', he: 'משקל גוף', en: 'Bodyweight' },
  { id: 'bands', he: 'גומיות', en: 'Resistance bands' },
  { id: 'kettlebell', he: 'קטלבל', en: 'Kettlebell' },
  { id: 'other', he: 'אחר', en: 'Other' },
]

export const DEFAULT_SOURCE =
  'FitTrack Pro original description, reviewed against the ACSM 2026 resistance-training guidance'

export function buildExercise(raw: RawExercise): Exercise {
  return {
    id: raw.id,
    name: raw.he,
    nameEn: raw.en,
    aliases: raw.al ?? [],
    primaryMuscle: raw.m,
    secondaryMuscles: raw.s ?? [],
    equipment: raw.eq,
    category: raw.c ?? 'strength',
    difficulty: raw.d ?? 'intermediate',
    location: raw.loc ?? (raw.eq === 'bodyweight' || raw.eq === 'bands' ? 'home' : 'gym'),
    mode: raw.mode ?? (raw.eq === 'bodyweight' ? 'bodyweight' : 'weight'),
    setup: raw.setup,
    execution: raw.exec,
    mistakes: raw.mis,
    safety: raw.safe,
    alternatives: raw.alt ?? [],
    source: raw.src ?? DEFAULT_SOURCE,
  }
}
