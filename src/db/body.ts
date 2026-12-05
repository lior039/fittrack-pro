import { createId } from '../lib/id'
import { deleteRecord, readAll, putRecord } from './index'
import type {
  ActivityRecord,
  MeasurementRecord,
  ProgressPhoto,
  RecoveryRecord,
  StepRecord,
  WeightRecord,
} from './types'

export async function listWeights(dbName?: string): Promise<WeightRecord[]> {
  return (await readAll<WeightRecord>('weights', dbName)).sort((a, b) => a.date.localeCompare(b.date))
}

/** One weight per day: re-weighing replaces the value instead of adding a row. */
export async function setWeight(date: string, kg: number, dbName?: string): Promise<WeightRecord> {
  const record: WeightRecord = { id: date, date, kg }
  await putRecord('weights', record, dbName)
  return record
}

export async function deleteWeight(date: string, dbName?: string): Promise<void> {
  await deleteRecord('weights', date, dbName)
}

export async function listSteps(dbName?: string): Promise<StepRecord[]> {
  return (await readAll<StepRecord>('steps', dbName))
    .filter((record) => Number.isFinite(record.steps))
    .sort((a, b) => a.date.localeCompare(b.date))
}

export async function setSteps(date: string, steps: number, dbName?: string): Promise<StepRecord> {
  const record: StepRecord = { id: date, date, steps: Math.max(0, Math.round(steps)) }
  await putRecord('steps', record, dbName)
  return record
}

export async function listActivity(dbName?: string): Promise<ActivityRecord[]> {
  return (await readAll<ActivityRecord>('activity', dbName)).sort((a, b) =>
    b.date.localeCompare(a.date),
  )
}

export async function addActivity(
  input: Omit<ActivityRecord, 'id'>,
  dbName?: string,
): Promise<ActivityRecord> {
  const record: ActivityRecord = { ...input, id: createId('act') }
  await putRecord('activity', record, dbName)
  return record
}

export async function deleteActivity(id: string, dbName?: string): Promise<void> {
  await deleteRecord('activity', id, dbName)
}

export async function listMeasurements(dbName?: string): Promise<MeasurementRecord[]> {
  return (await readAll<MeasurementRecord>('measurements', dbName)).sort((a, b) =>
    a.date.localeCompare(b.date),
  )
}

export async function saveMeasurement(
  measurement: MeasurementRecord,
  dbName?: string,
): Promise<void> {
  await putRecord('measurements', measurement, dbName)
}

export async function deleteMeasurement(id: string, dbName?: string): Promise<void> {
  await deleteRecord('measurements', id, dbName)
}

export async function listRecovery(dbName?: string): Promise<RecoveryRecord[]> {
  return (await readAll<RecoveryRecord>('recovery', dbName)).sort((a, b) =>
    a.date.localeCompare(b.date),
  )
}

export async function saveRecovery(record: RecoveryRecord, dbName?: string): Promise<void> {
  await putRecord('recovery', record, dbName)
}

export async function listPhotos(dbName?: string): Promise<ProgressPhoto[]> {
  return (await readAll<ProgressPhoto>('photos', dbName)).sort((a, b) => b.date.localeCompare(a.date))
}

export async function addPhoto(photo: Omit<ProgressPhoto, 'id' | 'createdAt'>, dbName?: string): Promise<ProgressPhoto> {
  const record: ProgressPhoto = { ...photo, id: createId('photo'), createdAt: new Date().toISOString() }
  await putRecord('photos', record, dbName)
  return record
}

export async function deletePhoto(id: string, dbName?: string): Promise<void> {
  await deleteRecord('photos', id, dbName)
}
