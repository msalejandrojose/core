/* eslint-disable @typescript-eslint/require-await -- dobles de prueba */
import type { WeddingActor } from '../../domain/services/wedding-actor';
import type { WeddingDetail } from '../ports/wedding-repository.port';
import { propose, scopeOf, type ToolCall } from './assistant-scope';

// Alguien con todos los perfiles a la vez: cada agente solo le da uno.
const everyone: WeddingActor = {
  userId: 'u1',
  planner: { read: true, write: true },
  venues: [{ venueId: 'v1', role: 'MANAGER' }],
  coupleWeddingIds: ['w1'],
  catererIds: ['c1'],
};
const sample = {
  id: 'w9',
  title: 'Ana & Leo',
  venue: { id: 'v9', name: 'Finca', city: null },
  caterer: { id: 'c9', name: 'Catering' },
} as WeddingDetail;

const scope = (call: Partial<ToolCall>, actor = everyone) =>
  scopeOf(
    { userId: 'u1', args: {}, ...call },
    { resolve: async () => actor },
    { findById: async (id) => (id === 'w9' ? sample : null) },
  );

describe('quién usa el agente', () => {
  it('deja solo los permisos de su público', async () => {
    const caterer = (await scope({ audience: 'CATERER' })).actor;
    expect(caterer).toMatchObject({
      planner: { read: false },
      venues: [],
      coupleWeddingIds: [],
      catererIds: ['c1'],
    });
    const venue = (await scope({ audience: 'VENUE' })).actor;
    expect(venue).toMatchObject({
      planner: { read: false },
      coupleWeddingIds: [],
      catererIds: [],
    });
  });

  it('el público manda sobre el código del agente', async () => {
    const s = await scope({
      audience: 'VENUE',
      agentCode: 'unaly-organizador',
    });
    expect(s.audience).toBe('VENUE');
  });

  it('en la web no hay permisos de nadie, aunque llegue una cuenta', async () => {
    const { actor } = await scope({ audience: 'PUBLIC' });
    expect(actor).toMatchObject({
      userId: '',
      planner: { read: false },
      venues: [],
      coupleWeddingIds: [],
      catererIds: [],
    });
  });

  it('sin cuenta no se usa el agente de otra persona', async () => {
    await expect(scope({ audience: 'COUPLE', userId: null })).rejects.toThrow(
      'cuenta',
    );
  });
});

describe('prueba desde el panel', () => {
  const test = { sampleId: 'w9', previews: [] };

  it('ve la boda de ejemplo como la vería su público', async () => {
    const as = async (audience: string) =>
      (await scope({ audience, test })).actor;
    expect((await as('COUPLE')).coupleWeddingIds).toEqual(['w9']);
    expect((await as('VENUE')).venues[0].venueId).toBe('v9');
    expect((await as('VENUE')).planner.read).toBe(false);
    expect((await as('CATERER')).catererIds).toEqual(['c9']);
  });

  it('no sirve para ver más de lo que ya ve quien prueba', async () => {
    const partial: WeddingActor = {
      ...everyone,
      planner: { read: true, write: true, areas: { finance: 'NONE' } },
    };
    await expect(scope({ audience: 'COUPLE', test }, partial)).rejects.toThrow(
      'no puede probar',
    );
    const own: WeddingActor = {
      ...everyone,
      planner: { read: true, write: true, onlyWeddingIds: ['w9'] },
    };
    await expect(scope({ audience: 'VENUE', test }, own)).rejects.toThrow(
      'no puede probar',
    );
  });

  it('enseña lo que propondría y no guarda nada', async () => {
    const createDraft = jest.fn();
    const call: ToolCall = {
      userId: 'u1',
      audience: 'COUPLE',
      test: { sampleId: 'w9', previews: [] },
      args: {},
    };
    const s = await scope(call);
    await propose({ createDraft }, call, s, 'CONTACT', {
      name: 'Ana',
      date: null,
      guests: 80,
      area: null,
      notes: null,
    });
    expect(createDraft).not.toHaveBeenCalled();
    expect(call.test!.previews[0].lines).toEqual([
      'Nombre: Ana',
      'Invitados: 80',
    ]);
  });
});
