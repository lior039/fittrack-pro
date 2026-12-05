import { useMemo, useState } from 'react'
import { useI18n } from '../../i18n/I18nProvider'
import { goBack, navigate, readLocation } from '../../navigation'
import { EmptyState, ScreenHeader, TabBar } from '../../components/ui'
import { ArrowIcon, SearchIcon } from '../../components/icons'
import {
  EQUIPMENT,
  MUSCLES,
  countsByMuscle,
  getExercise,
  searchExercises,
  substitutesFor,
} from '../../data/exercises'
import { MuscleMap } from '../../components/MuscleMap'
import type { Exercise, Muscle } from '../../data/exercises'

type MuscleFilter = Muscle | 'all'

export function LibraryScreen() {
  const { segments } = readLocation()
  const detailId = segments[1]
  const detail = detailId ? getExercise(detailId) : undefined

  if (detail) return <ExerciseDetail exercise={detail} />

  return <ExerciseList />
}

function ExerciseList() {
  const { t, language } = useI18n()
  const [query, setQuery] = useState('')
  const [muscle, setMuscle] = useState<MuscleFilter>('all')
  const [equipment, setEquipment] = useState<Exercise['equipment'] | 'all'>('all')
  const [difficulty, setDifficulty] = useState<Exercise['difficulty'] | 'all'>('all')
  const counts = useMemo(() => countsByMuscle(), [])

  const results = useMemo(
    () => searchExercises({ query, muscle, equipment, difficulty }),
    [query, muscle, equipment, difficulty],
  )

  const muscleOptions: { value: MuscleFilter; label: string }[] = [
    { value: 'all', label: t.workouts.allMuscles },
    ...MUSCLES.map((entry) => ({ value: entry.id as MuscleFilter, label: language === 'he' ? entry.he : entry.en })),
  ]

  return (
    <div className="mx-auto w-full max-w-md px-5 pb-6">
      <ScreenHeader
        title={t.workouts.libraryTitle}
        subtitle={t.workouts.libraryBody}
        back={() => goBack('workouts')}
      />

      <label className="mt-4 flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2.5">
        <SearchIcon className="size-4 text-muted" />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t.workouts.searchExercises}
          className="w-full bg-transparent text-sm outline-none"
        />
      </label>

      <MuscleMap counts={counts} selected={muscle} onSelect={setMuscle} />

      <div className="-mx-5 mt-3 overflow-x-auto px-5 no-scrollbar">
        <div className="flex gap-2">
          {muscleOptions.map((option) => {
            const active = option.value === muscle
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => setMuscle(option.value)}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-bold transition ${
                  active
                    ? 'border-accent bg-accent text-accent-ink'
                    : 'border-line bg-surface text-muted'
                }`}
              >
                {option.label}
              </button>
            )
          })}
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold text-muted">
          {results.length} {t.workouts.exercisesCount}
        </p>
        <div className="flex items-center gap-1.5">
          <select
            value={equipment}
            aria-label={t.workouts.equipment}
            onChange={(event) => setEquipment(event.target.value as Exercise['equipment'] | 'all')}
            className="rounded-lg border border-line bg-surface px-2 py-1 text-[11px] font-semibold"
          >
            <option value="all">{t.workouts.allEquipment}</option>
            {EQUIPMENT.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {language === 'he' ? entry.he : entry.en}
              </option>
            ))}
          </select>
          <select
            value={difficulty}
            aria-label={t.features.library.difficulty}
            onChange={(event) =>
              setDifficulty(event.target.value as Exercise['difficulty'] | 'all')
            }
            className="rounded-lg border border-line bg-surface px-2 py-1 text-[11px] font-semibold"
          >
            <option value="all">{t.features.library.allLevels}</option>
            <option value="beginner">{t.workouts.beginner}</option>
            <option value="intermediate">{t.workouts.intermediate}</option>
            <option value="advanced">{t.workouts.advanced}</option>
          </select>
        </div>
      </div>

      {results.length === 0 ? (
        <EmptyState title={t.workouts.noResults} body={t.workouts.noResultsBody} />
      ) : (
        <div className="mt-3 space-y-2">
          {results.map((exercise) => (
            <button
              key={exercise.id}
              type="button"
              onClick={() => navigate(`workouts/library/${exercise.id}`)}
              className="card flex w-full items-center justify-between gap-3 p-3.5 text-start transition active:scale-[0.99]"
            >
              <span className="min-w-0">
                <span className="block truncate text-sm font-bold">
                  {language === 'he' ? exercise.name : exercise.nameEn}
                </span>
                <span className="mt-0.5 block truncate text-[10px] font-semibold uppercase tracking-wide text-muted">
                  {muscleName(exercise.primaryMuscle, language)} ·{' '}
                  {equipmentName(exercise.equipment, language)} · {exercise.location === 'home' ? t.workouts.home : exercise.location === 'gym' ? t.workouts.gym : t.workouts.both}
                </span>
              </span>
              <ArrowIcon className="size-4 shrink-0 text-muted rtl:rotate-180" />
            </button>
          ))}
        </div>
      )}
      <TabBar
        value="library"
        label={t.workouts.title}
        onChange={(value) => navigate(`workouts/${value === 'library' ? 'library' : value}`)}
        tabs={[
          { value: 'plans', label: t.workouts.tabPlans },
          { value: 'library', label: t.workouts.tabLibrary },
          { value: 'history', label: t.workouts.tabHistory },
        ]}
      />
    </div>
  )
}

function ExerciseDetail({ exercise }: { exercise: Exercise }) {
  const { t, language } = useI18n()
  const name = language === 'he' ? exercise.name : exercise.nameEn

  return (
    <div className="mx-auto w-full max-w-md px-5 pb-8">
      <ScreenHeader title={name} subtitle={exercise.nameEn} back={() => goBack('workouts')} />

      <div className="mt-4 flex flex-wrap gap-1.5">
        <span className="chip">{muscleName(exercise.primaryMuscle, language)}</span>
        <span className="chip">{equipmentName(exercise.equipment, language)}</span>
        <span className="chip">
          {exercise.difficulty === 'beginner'
            ? t.workouts.beginner
            : exercise.difficulty === 'advanced'
              ? t.workouts.advanced
              : t.workouts.intermediate}
        </span>
        <span className="chip">
          {exercise.location === 'home'
            ? t.workouts.home
            : exercise.location === 'gym'
              ? t.workouts.gym
              : t.workouts.both}
        </span>
      </div>

      <section className="card mt-4 divide-y divide-line">
        <DetailRow title={t.workouts.setup} body={exercise.setup} />
        <DetailRow title={t.workouts.execution} body={exercise.execution} />
        <DetailRow title={t.workouts.mistakes} body={exercise.mistakes} />
        <DetailRow title={t.workouts.safety} body={exercise.safety} />
        {exercise.secondaryMuscles.length > 0 ? (
          <DetailRow
            title={t.workouts.secondaryMuscles}
            body={exercise.secondaryMuscles.map((muscle) => muscleName(muscle, language)).join(' · ')}
          />
        ) : null}
      </section>

      {exercise.alternatives.length > 0 ? (
        <section className="mt-4">
          <h2 className="px-1 text-[11px] font-bold uppercase tracking-wide text-muted">
            {t.workouts.alternatives}
          </h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {exercise.alternatives.map((id) => {
              const alternative = getExercise(id)
              if (!alternative) return null
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => navigate(`workouts/library/${id}`)}
                  className="rounded-full border border-line bg-surface px-3 py-1.5 text-[11px] font-bold"
                >
                  {language === 'he' ? alternative.name : alternative.nameEn}
                </button>
              )
            })}
          </div>
        </section>
      ) : null}

      <Substitutes exercise={exercise} />

      <p className="mt-5 px-1 text-[10px] leading-relaxed text-muted/80">{exercise.source}</p>
    </div>
  )
}

function Substitutes({ exercise }: { exercise: Exercise }) {
  const { t, language } = useI18n()
  const substitutes = substitutesFor(exercise.id, 4)
  if (substitutes.length === 0) return null
  return (
    <section className="mt-4">
      <h2 className="px-1 text-[11px] font-bold uppercase tracking-wide text-muted">
        {t.features.library.substitutes}
      </h2>
      <div className="mt-2 space-y-1.5">
        {substitutes.map((alternative) => (
          <button
            key={alternative.id}
            type="button"
            onClick={() => navigate(`workouts/library/${alternative.id}`)}
            className="card flex w-full items-center justify-between gap-2 p-2.5 text-start"
          >
            <span className="min-w-0">
              <span className="block truncate text-[11px] font-bold">
                {language === 'he' ? alternative.name : alternative.nameEn}
              </span>
              <span className="block text-[10px] text-muted">
                {muscleName(alternative.primaryMuscle, language)} ·{' '}
                {equipmentName(alternative.equipment, language)}
              </span>
            </span>
            <ArrowIcon className="size-3.5 shrink-0 text-muted rtl:rotate-180" />
          </button>
        ))}
      </div>
    </section>
  )
}

function DetailRow({ title, body }: { title: string; body: string }) {
  return (
    <div className="p-4">
      <p className="text-[10px] font-bold uppercase tracking-wide text-accent">{title}</p>
      <p className="mt-1.5 text-xs leading-relaxed text-ink">{body}</p>
    </div>
  )
}

function muscleName(muscle: Muscle, language: 'he' | 'en'): string {
  const entry = MUSCLES.find((item) => item.id === muscle)
  return entry ? (language === 'he' ? entry.he : entry.en) : muscle
}

function equipmentName(equipment: Exercise['equipment'], language: 'he' | 'en'): string {
  const entry = EQUIPMENT.find((item) => item.id === equipment)
  return entry ? (language === 'he' ? entry.he : entry.en) : equipment
}
