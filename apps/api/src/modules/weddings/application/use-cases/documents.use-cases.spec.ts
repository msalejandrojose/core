/* eslint-disable @typescript-eslint/require-await, @typescript-eslint/unbound-method -- dobles de prueba con jest.fn */
import type { StoragePort } from '../../../storage/application/ports/storage.port';
import type { FileViewTokenService } from '../../../storage/infrastructure/http/file-view-token.service';
import { WeddingInvalidError } from '../../domain/errors/wedding.errors';
import type { WeddingActor } from '../../domain/services/wedding-actor';
import type {
  WeddingDocument,
  WeddingPlanningRepositoryPort,
} from '../ports/wedding-planning-repository.port';
import type {
  WeddingDetail,
  WeddingRepositoryPort,
} from '../ports/wedding-repository.port';
import { DocumentsUseCases } from './documents.use-cases';

const planner: WeddingActor = {
  userId: 'admin',
  planner: { read: true, write: true },
  venues: [],
  coupleWeddingIds: [],
};
const manager: WeddingActor = {
  userId: 'gerente',
  planner: { read: false, write: false },
  venues: [{ venueId: 'v1', role: 'MANAGER' }],
  coupleWeddingIds: [],
};

describe('DocumentsUseCases.create', () => {
  function setup() {
    const planning = {
      fileExists: jest.fn(
        async (_id: string, owner?: string) => !owner || owner === 'gerente',
      ),
      createDocument: jest.fn(
        async () =>
          ({
            id: 'd1',
            uploadedBy: null,
            signatures: [],
          }) as unknown as WeddingDocument,
      ),
    } as unknown as WeddingPlanningRepositoryPort;
    const weddings = {
      findById: jest.fn(
        async () =>
          ({
            id: 'w1',
            venue: { id: 'v1' },
            couple: [],
          }) as unknown as WeddingDetail,
      ),
    } as unknown as WeddingRepositoryPort;
    const uc = new DocumentsUseCases(
      planning,
      weddings,
      {} as StoragePort,
      {} as FileViewTokenService,
    );
    return { uc, planning };
  }

  it('la finca solo adjunta ficheros que ha subido ella', async () => {
    const { uc, planning } = setup();
    await uc.create(manager, 'w1', { fileId: 'f1', title: 'Plano' });
    expect(planning.fileExists).toHaveBeenCalledWith('f1', 'gerente');
  });

  it('rechaza el fichero de otra persona', async () => {
    const { uc, planning } = setup();
    (planning.fileExists as jest.Mock).mockResolvedValueOnce(false);
    await expect(
      uc.create(manager, 'w1', { fileId: 'ajeno', title: 'Plano' }),
    ).rejects.toBeInstanceOf(WeddingInvalidError);
    expect(planning.createDocument).not.toHaveBeenCalled();
  });

  it('el organizador puede adjuntar cualquier fichero', async () => {
    const { uc, planning } = setup();
    await uc.create(planner, 'w1', { fileId: 'f1', title: 'Contrato' });
    expect(planning.fileExists).toHaveBeenCalledWith('f1', undefined);
  });
});
