import type { DiaryEntry, StepRecord, WeightRecord, WorkoutRecord } from '../db/types'

/** Escapes a single CSV cell: quotes, separators and newlines. */
export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return ''
  const text = String(value)
  if (/[",\n\r;]/.test(text)) return `"${text.replace(/"/g, '""')}"`
  return text
}

export function toCsv(rows: (string | number | null)[][]): string {
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n')
}

export interface CsvBundle {
  workouts: WorkoutRecord[]
  diary: DiaryEntry[]
  weights: WeightRecord[]
  steps: StepRecord[]
}

const total = (values: (number | null)[]): number | null => {
  const known = values.filter((value): value is number => value !== null)
  if (known.length === 0) return null
  return Math.round(known.reduce((sum, value) => sum + value, 0) * 10) / 10
}

/**
 * One CSV document with labelled sections. Only records passed in are
 * exported; nothing is synthesised to fill empty days.
 */
export function buildCsv(bundle: CsvBundle): string {
  const sections: string[] = []

  sections.push(
    toCsv([
      ['Workouts'],
      ['date', 'name', 'exercises', 'sets', 'completed', 'duration_min', 'notes'],
      ...bundle.workouts.map((workout) => {
        const sets = workout.exercises.reduce((sum, exercise) => sum + exercise.sets.length, 0)
        const completed = workout.exercises.reduce(
          (sum, exercise) => sum + exercise.sets.filter((set) => set.completed).length,
          0,
        )
        return [
          workout.date,
          workout.name,
          workout.exercises.length,
          sets,
          completed,
          workout.durationSec === null ? null : Math.round(workout.durationSec / 60),
          workout.notes,
        ]
      }),
    ]),
  )

  sections.push(
    toCsv([
      ['Nutrition diary'],
      ['date', 'meal', 'food', 'grams', 'kcal', 'protein_g', 'carbs_g', 'fat_g', 'estimated'],
      ...bundle.diary.map((entry) => [
        entry.date,
        entry.meal,
        entry.name,
        entry.grams,
        entry.nutrients?.kcal ?? entry.calories ?? null,
        entry.nutrients?.protein ?? entry.protein ?? null,
        entry.nutrients?.carbs ?? entry.carbs ?? null,
        entry.nutrients?.fat ?? entry.fat ?? null,
        entry.estimated ? 'yes' : 'no',
      ]),
    ]),
  )

  sections.push(
    toCsv([
      ['Body weight'],
      ['date', 'kg'],
      ...bundle.weights.map((record) => [record.date, record.kg]),
    ]),
  )

  sections.push(
    toCsv([
      ['Steps'],
      ['date', 'steps'],
      ...bundle.steps.map((record) => [record.date, record.steps]),
    ]),
  )

  return sections.join('\r\n\r\n')
}

export function csvFileName(date = new Date()): string {
  const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`
  return `fittrack-export-${key}.csv`
}

/** Package totals used by the tests and the settings hint. */
export function csvSummary(bundle: CsvBundle) {
  return {
    workouts: bundle.workouts.length,
    diaryEntries: bundle.diary.length,
    weightEntries: bundle.weights.length,
    stepEntries: bundle.steps.length,
    totalCalories: total(bundle.diary.map((entry) => entry.nutrients?.kcal ?? entry.calories ?? null)),
  }
}
