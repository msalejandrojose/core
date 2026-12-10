import { NotFoundException } from '@nestjs/common';
import type { BrioRoutineRepositoryPort } from '../ports/routine.port';
import {
  GetExerciseNotesUseCase,
  SaveExerciseNoteUseCase,
} from './routine.use-cases';

const saveMock = jest.fn();
const notesMock = jest.fn();
const repo = (ok = true) => {
  saveMock.mockReset().mockResolvedValue(ok);
  notesMock.mockReset().mockResolvedValue([{ exerciseId: 'e', note: 'n' }]);
  return {
    exerciseNotes: notesMock,
    saveExerciseNote: saveMock,
  } as unknown as BrioRoutineRepositoryPort;
};

describe('notas de ejercicio', () => {
  it('guarda la nota limpia (espacios y largo)', async () => {
    const r = repo();
    const out = await new SaveExerciseNoteUseCase(r).execute(
      'u',
      'e',
      '  agarre   estrecho \n banco 3 ',
    );
    expect(out).toEqual({ exerciseId: 'e', note: 'agarre estrecho banco 3' });
    expect(saveMock).toHaveBeenCalledWith('u', 'e', 'agarre estrecho banco 3');
  });

  it('corta a 300 caracteres', async () => {
    const r = repo();
    const out = await new SaveExerciseNoteUseCase(r).execute(
      'u',
      'e',
      'x'.repeat(400),
    );
    expect(out.note).toHaveLength(300);
  });

  it('un ejercicio que no ves da 404', async () => {
    await expect(
      new SaveExerciseNoteUseCase(repo(false)).execute('u', 'e', 'n'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('lee las notas de como mucho 60 ejercicios', async () => {
    const r = repo();
    const ids = Array.from({ length: 80 }, (_, k) => `e${k}`);
    await new GetExerciseNotesUseCase(r).execute('u', ids);
    const [, sent] = notesMock.mock.calls[0] as [string, string[]];
    expect(sent).toHaveLength(60);
  });
});
