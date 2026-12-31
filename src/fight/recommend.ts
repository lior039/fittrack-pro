import type { ActivityRecord, RecoveryRecord, WorkoutRecord } from '../db/types'
import { getExercise } from '../data/exercises'
import { getSessionSpec, type SessionSpec } from './curriculum'
import type { FightProfile } from './safety'
import type { FightSessionRecord } from './store'

export type Readiness = 'good' | 'tired' | 'sore' | 'pain' | null

export interface Recommendation {
  mode: 'plan' | 'hands-focus' | 'recovery' | 'stop'
  spec: SessionSpec | undefined
  minutes: FightProfile['minutes']
  noKicks: boolean
  /** Shown only when the underlying activity is known. */
  reason: string | null
  /** Honest note about missing data. */
  dataNote: string | null
}

const LEG_MUSCLES = new Set(['quads', 'hamstrings', 'glutes', 'calves'])

function legHeavy(workout: WorkoutRecord): boolean {
  let legSets = 0
  let allSets = 0
  for (const ex of workout.exercises) {
    const done = ex.sets.filter((s) => s.completed).length
    allSets += done
    const muscle = getExercise(ex.exerciseId)?.primaryMuscle
    if (muscle && LEG_MUSCLES.has(muscle)) legSets += done
  }
  return legSets >= 6 && legSets >= allSets * 0.4
}

const SPORT_LABEL: Partial<Record<ActivityRecord['type'], string>> = {
  basketball: 'כדורסל',
  football: 'כדורגל',
  running: 'ריצה',
}

/**
 * Explains today's suggestion from logged data only. Food intake is never used and no
 * recovery score is invented. The user can always override within the safety limits.
 */
export function recommend(input: {
  profile: FightProfile
  today: string
  yesterday: string
  workouts: WorkoutRecord[]
  activities: ActivityRecord[]
  recovery: RecoveryRecord | null
  fightSessions: FightSessionRecord[]
  readiness: Readiness
}): Recommendation {
  const { profile } = input
  const spec = getSessionSpec(profile.plan.week, profile.plan.slot)
  const base: Recommendation = {
    mode: 'plan',
    spec,
    minutes: profile.minutes,
    noKicks: false,
    reason: null,
    dataNote: null,
  }

  if (input.readiness === 'pain') {
    return {
      ...base,
      mode: 'stop',
      reason: 'דיווחת על כאב. היום לא מתאמנים. אם הכאב נמשך, כדאי לפנות לגורם רפואי.',
    }
  }

  const recent = (date: string) => date === input.today || date === input.yesterday
  const hardSport = input.activities.find(
    (a) =>
      recent(a.date) &&
      (a.type === 'basketball' || a.type === 'football' || a.type === 'running') &&
      (a.intensity === 'vigorous' || a.minutes >= 75),
  )
  const legDay = input.workouts.find((w) => recent(w.date) && w.completed !== false && legHeavy(w))
  const fightYesterday = input.fightSessions.find((s) => s.date === input.yesterday && s.status === 'completed')

  const known = input.workouts.some((w) => recent(w.date)) || input.activities.some((a) => recent(a.date)) || !!fightYesterday
  const dataNote = known ? null : 'אין לי נתוני פעילות מאתמול או מהיום, ולכן ההמלצה לפי התוכנית בלבד.'

  if (input.readiness === 'sore' || (input.recovery?.soreness ?? 0) >= 4) {
    return {
      ...base,
      mode: 'recovery',
      minutes: 15,
      reason: 'דיווחת על כאבי שרירים. מוצע אימון התאוששות קל או שיעור טכניקה קצר בצל.',
      dataNote,
    }
  }

  if (hardSport) {
    const label = SPORT_LABEL[hardSport.type] ?? 'פעילות'
    const when = hardSport.date === input.today ? 'היום' : 'אתמול'
    return {
      ...base,
      mode: 'recovery',
      minutes: 15,
      reason: `${when} היה ${label} עצים. מוצעת התאוששות קלה או שיעור קצר. אפשר לבחור את אימון התוכנית במקום.`,
      dataNote,
    }
  }

  if (legDay) {
    const when = legDay.date === input.today ? 'היום' : 'אתמול'
    return {
      ...base,
      mode: 'hands-focus',
      noKicks: true,
      minutes: input.readiness === 'tired' ? 15 : profile.minutes,
      reason: `${when} היה אימון רגליים. היום נתמקד בגארד ובידיים, בלי בעיטות.`,
      dataNote,
    }
  }

  if (input.readiness === 'tired') {
    return { ...base, minutes: 15, reason: 'דיווחת על עייפות. אותו שיעור בגרסה קצרה של 15 דקות.', dataNote }
  }

  return { ...base, dataNote }
}
