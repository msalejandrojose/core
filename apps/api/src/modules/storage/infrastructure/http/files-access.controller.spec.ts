/* eslint-disable @typescript-eslint/unbound-method -- dobles de prueba con jest.fn */
import { NotFoundException } from '@nestjs/common';
import type { AccessTokenPayload } from '../../../iam/application/ports/token-issuer.port';
import type { ResolvePermissionUseCase } from '../../../iam/application/use-cases/resolve-permission.use-case';
import type { StoredFile } from '../../domain/entities/stored-file.entity';
import { IS_PUBLIC_KEY } from '../../../iam/infrastructure/http/decorators/public.decorator';
import { FilesController } from './files.controller';

// Cada fichero es de quien lo subió: sin permiso sobre la sección `files`
// nadie lista, ve ni borra ficheros ajenos.
describe('FilesController — acceso por propietario', () => {
  const file: StoredFile = {
    id: 'f1',
    ownerUserId: 'ana',
    originalName: 'contrato.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 1,
    driver: 'LOCAL',
    status: 'READY',
    storageKey: 'k',
    deletedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const user = (sub: string) => ({ sub }) as AccessTokenPayload;

  function setup(allowed = false) {
    const getFile = { execute: jest.fn().mockResolvedValue(file) };
    const listFiles = {
      execute: jest.fn().mockResolvedValue({ items: [], total: 0 }),
    };
    const uploadFile = { execute: jest.fn().mockResolvedValue(file) };
    const deleteFile = { execute: jest.fn() };
    const viewTokens = { issue: jest.fn().mockReturnValue('tok') };
    const permissions = {
      isAllowed: jest.fn().mockResolvedValue(allowed),
    } as unknown as ResolvePermissionUseCase;
    const ctrl = new FilesController(
      uploadFile as never,
      getFile as never,
      listFiles as never,
      deleteFile as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      viewTokens as never,
      permissions,
    );
    return { ctrl, listFiles, uploadFile, deleteFile, permissions };
  }

  it('guarda quién sube el fichero', async () => {
    const { ctrl, uploadFile } = setup();
    await ctrl.upload(user('ana'), {
      originalname: 'a.pdf',
      mimetype: 'application/pdf',
      buffer: Buffer.from('x'),
    } as Express.Multer.File);
    expect(uploadFile.execute).toHaveBeenCalledWith(
      expect.objectContaining({ ownerUserId: 'ana' }),
    );
  });

  it('sin permiso, cada uno lista solo lo suyo', async () => {
    const { ctrl, listFiles } = setup(false);
    await ctrl.list(user('pepe'), {});
    expect(listFiles.execute).toHaveBeenCalledWith({ ownerUserId: 'pepe' });
  });

  it('con permiso sobre la sección se listan todos', async () => {
    const { ctrl, listFiles } = setup(true);
    await ctrl.list(user('admin'), {});
    expect(listFiles.execute).toHaveBeenCalledWith({});
  });

  it('el dueño ve su fichero', async () => {
    const { ctrl } = setup(false);
    await expect(ctrl.viewUrl(user('ana'), 'f1')).resolves.toEqual({
      url: '/files/view?token=tok',
    });
  });

  it('un tercero sin permiso no ve ni borra el fichero', async () => {
    const { ctrl, deleteFile } = setup(false);
    await expect(ctrl.viewUrl(user('pepe'), 'f1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(ctrl.get(user('pepe'), 'f1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(
      ctrl.viewById(user('pepe'), 'f1', {} as never, {} as never),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(ctrl.remove(user('pepe'), 'f1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(deleteFile.execute).not.toHaveBeenCalled();
  });

  it('con permiso sobre la sección se ve cualquier fichero', async () => {
    const { ctrl, permissions } = setup(true);
    await ctrl.viewUrl(user('admin'), 'f1');
    expect(permissions.isAllowed).toHaveBeenCalledWith(
      'admin',
      'files',
      'READ',
    );
  });

  // Un id acaba en registros, correos o capturas: no puede bastar para abrirlo.
  it('solo se abre sin sesión con un token de corta duración', () => {
    const open = Object.getOwnPropertyNames(FilesController.prototype).filter(
      (m) =>
        Reflect.getMetadata(
          IS_PUBLIC_KEY,
          FilesController.prototype[m as keyof FilesController],
        ),
    );
    expect(open.sort()).toEqual(['raw', 'view']);
  });
});
