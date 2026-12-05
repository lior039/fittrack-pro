import { useEffect, useState } from 'react'
import { listAllDiary } from '../db/nutrition'
import { listWorkouts } from '../db/workouts'
import { listRecovery } from '../db/recovery'
import { listWeights } from '../db/body'
import { listPlannerRange } from '../db/planner'
import { addDays, toDayKey } from '../lib/format'
import { useSettings } from '../state/SettingsProvider'

export interface CoachMetrics {
  proteinAvg7: number | null
  sleepAvg7: number | null
  sorenessAvg7: number | null
  weightChange7: number | null
  weightKg: number | null
  daysSinceLastWorkout: number | null
  plannedToday: string | null
}

const EMPTY: CoachMetrics = {
  proteinAvg7: null,
  sleepAvg7: null,
  sorenessAvg7: null,
  weightChange7: null,
  weightKg: null,
  daysSinceLastWorkout: null,
  plannedToday: null,
}

const average = (values: (number | null)[]): number | null => {
  const known = values.filter((value): value is number => value !== null)
  if (known.length === 0) return null
  return known.reduce((sum, value) => sum + value, 0) / known.length
}

/** Every value comes from stored records; missing data stays null. */
export function useCoachData(): CoachMetrics {
  const { settings } = useSettings()
  const [metrics, setMetrics] = useState<CoachMetrics | null>(null)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      const today = new Date()
      const todayKey = toDayKey(today)
      const from = toDayKey(addDays(today, -6))
      try {
        const [diary, workouts, recovery, weights, planned] = await Promise.all([
          listAllDiary(),
          listWorkouts(),
          listRecovery(),
          listWeights(),
          listPlannerRange(todayKey, todayKey),
        ])
        if (cancelled) return

        const byDay = new Map<string, number[]>()
        for (const entry of diary) {
          if (entry.date < from || entry.date > todayKey) continue
          const protein = entry.nutrients?.protein ?? entry.protein ?? null
          if (protein === null) continue
          byDay.set(entry.date, [...(byDay.get(entry.date) ?? []), protein])
        }
        const dailyProtein = [...byDay.values()].map((values) =>
          values.reduce((sum, value) => sum + value, 0),
        )

        const recentRecovery = recovery.filter((entry) => entry.date >= from)
        const sortedWeights = [...weights].sort((a, b) => a.date.localeCompare(b.date))
        const latest = sortedWeights.at(-1) ?? null
        const weekAgo = sortedWeights.filter((entry) => entry.date <= toDayKey(addDays(today, -7))).at(-1)
        const lastWorkout = [...workouts].sort((a, b) => b.date.localeCompare(a.date))[0] ?? null

        setMetrics({
          proteinAvg7: dailyProtein.length === 0 ? null : average(dailyProtein),
          sleepAvg7: average(recentRecovery.map((entry) => entry.sleepHours)),
          sorenessAvg7: average(recentRecovery.map((entry) => entry.soreness)),
          weightChange7:
            latest && weekAgo ? latest.kg - weekAgo.kg : null,
          weightKg: latest?.kg ?? null,
          daysSinceLastWorkout: lastWorkout
            ? Math.max(0, Math.round((today.getTime() - new Date(`${lastWorkout.date}T12:00:00`).getTime()) / 86_400_000))
            : null,
          plannedToday: planned[0]?.title ?? null,
        })
      } catch {
        if (!cancelled) setMetrics(EMPTY)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [settings.updatedAt])

  return metrics ?? EMPTY
}
