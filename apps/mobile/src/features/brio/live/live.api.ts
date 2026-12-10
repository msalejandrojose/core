import { call } from '../api';
import type { PreviousSets } from './live-workout';

/** Lo que hiciste la última vez en cada ejercicio (series de trabajo). */
export const previousSetsApi = {
  get: (exerciseIds: string[]) =>
    exerciseIds.length
      ? call<PreviousSets[]>('GET', `/brio/routines/previous-sets?exerciseIds=${exerciseIds.map(encodeURIComponent).join(',')}`)
      : Promise.resolve([] as PreviousSets[]),
};

export interface ExerciseNote {
  exerciseId: string;
  note: string;
}

/** Tus notas en cada ejercicio («agarre estrecho», «banco en 3»): salen cada vez que lo haces. */
export const exerciseNotesApi = {
  get: (exerciseIds: string[]) =>
    exerciseIds.length
      ? call<ExerciseNote[]>('GET', `/brio/routines/exercise-notes?exerciseIds=${exerciseIds.map(encodeURIComponent).join(',')}`)
      : Promise.resolve([] as ExerciseNote[]),
  save: (exerciseId: string, note: string) =>
    call<ExerciseNote>('PUT', `/brio/routines/exercise-notes/${encodeURIComponent(exerciseId)}`, { body: { note } }),
};
