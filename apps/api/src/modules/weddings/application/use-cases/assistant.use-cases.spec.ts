/* eslint-disable @typescript-eslint/require-await, @typescript-eslint/unbound-method -- dobles de prueba con jest.fn */
import { viewOfAgent } from '../../domain/services/assistant';
import type { WeddingActor } from '../../domain/services/wedding-actor';
import type {
  DraftRow,
  WeddingAssistantRepositoryPort,
} from '../ports/wedding-assistant-repository.port';
import type { WeddingOpsRepositoryPort } from '../ports/wedding-ops-repository.port';
import type { WeddingRepositoryPort } from '../ports/wedding-repository.port';
import type { AgentConnectorsUseCases } from './agent-connectors.use-cases';
import { AssistantUseCases } from './assistant.use-cases';
import type { MessagesUseCases } from './messages.use-cases';
import type { RemindersUseCases } from './reminders.use-cases';
import type { WeddingActorResolver } from './wedding-actor.resolver';

// Una persona que es organizadora y además gerente de una finca.
const both: WeddingActor = {
  userId: 'u1',
  planner: { read: true, write: true },
  venues: [{ venueId: 'v1', role: 'MANAGER' }],
  coupleWeddingIds: [],
};
const coupleActor: WeddingActor = {
  userId: 'novia',
  planner: { read: false, write: false },
  venues: [],
  coupleWeddingIds: ['w1'],
};

function setup(actor: WeddingActor) {
  const drafts: DraftRow[] = [];
  const repo = {
    payments: jest.fn(async () => []),
    weddingDetail: jest.fn(async () => ({
      id: 'w1',
      title: 'Lucía & Marcos',
      date: new Date('2026-12-12'),
      status: 'BOOKED',
      venue: { id: 'v1', name: 'Finca El Olivar' },
      estimatedGuests: 186,
      guests: { total: 186, attending: 172, pending: 14 },
      rsvpDeadline: null,
      coordinator: null,
      guestsDeclined: 0,
      children: 6,
      allergens: [],
      menus: [],
      dietaryNotes: 0,
      tasks: [
        {
          title: 'Montaje lluvia',
          responsible: 'VENUE' as const,
          status: 'TODO',
          dueDate: null,
          visibleToCouple: false,
        },
        {
          title: 'Pagar',
          responsible: 'COUPLE' as const,
          status: 'TODO',
          dueDate: null,
          visibleToCouple: true,
        },
      ],
      timeline: [],
      payments: [
        {
          concept: 'Pago final',
          amountCents: 1280000,
          dueDate: null,
          status: 'PENDING',
          payer: null,
        },
      ],
      pendingSignatures: [],
    })),
    createDraft: jest.fn(
      async (
        d: Omit<
          DraftRow,
          'id' | 'status' | 'resultId' | 'createdAt' | 'resolvedAt'
        >,
      ) => {
        const row: DraftRow = {
          id: `d${drafts.length + 1}`,
          status: 'PENDING',
          resultId: null,
          createdAt: new Date(),
          resolvedAt: null,
          ...d,
        };
        drafts.push(row);
        return row;
      },
    ),
    findDraft: jest.fn(
      async (id: string) => drafts.find((d) => d.id === id) ?? null,
    ),
    resolveDraft: jest.fn(
      async (
        id: string,
        status: DraftRow['status'],
        resultId: string | null,
      ) => ({
        ...drafts.find((d) => d.id === id)!,
        status,
        resultId,
      }),
    ),
  } as unknown as jest.Mocked<WeddingAssistantRepositoryPort>;
  const weddings = {
    findById: jest.fn(async () => ({
      id: 'w1',
      title: 'Lucía & Marcos',
      venue: { id: 'v1', name: 'Finca El Olivar', city: null },
      couple: [],
    })) as unknown as WeddingRepositoryPort['findById'],
  } as unknown as jest.Mocked<WeddingRepositoryPort>;
  const messages = {
    create: jest.fn(async () => ({ thread: { id: 't1' } })),
    post: jest.fn(),
  } as unknown as jest.Mocked<MessagesUseCases>;
  const actors = {
    resolve: jest.fn(async () => actor),
  } as unknown as WeddingActorResolver;
  const uc = new AssistantUseCases(
    repo,
    weddings,
    {} as WeddingOpsRepositoryPort,
    actors,
    messages,
    {} as RemindersUseCases,
    {} as AgentConnectorsUseCases,
  );
  return { uc, repo, messages, drafts };
}

describe('asistente de Unaly', () => {
  it('reconoce el agente de cada vista', () => {
    expect(viewOfAgent('unaly-finca')).toBe('VENUE');
    expect(viewOfAgent('asistente')).toBeNull();
  });

  it('la finca no ve pagos aunque la persona sea también organizadora', async () => {
    const { uc, repo } = setup(both);
    const out = await uc.pendingPayments({
      userId: 'u1',
      agentCode: 'unaly-finca',
      args: {},
    });
    expect(out).toHaveProperty('error');
    expect(repo.payments).not.toHaveBeenCalled();
    const summary = await uc.weddingSummary({
      userId: 'u1',
      agentCode: 'unaly-finca',
      args: { bodaId: 'w1' },
    });
    expect(summary).not.toHaveProperty('pagosPendientes');
    expect(summary.tareasAbiertas.map((t) => t.tarea)).toEqual([
      'Montaje lluvia',
    ]);
  });

  it('el organizador sí ve los pagos', async () => {
    const { uc } = setup(both);
    const summary = await uc.weddingSummary({
      userId: 'u1',
      agentCode: 'unaly-organizador',
      args: { bodaId: 'w1' },
    });
    expect(summary.pagosPendientes?.[0].importe).toMatch(/12\.800/);
  });

  it('proponer un mensaje no lo envía; confirmarlo sí', async () => {
    const { uc, messages } = setup(coupleActor);
    const out = await uc.proposeMessage({
      userId: 'novia',
      agentCode: 'unaly-novios',
      conversationId: 'c1',
      args: {
        bodaId: 'w1',
        para: 'ORGANIZACION',
        texto: '¿A qué hora sale el bus?',
      },
    });
    expect(out.estado).toBe('PENDIENTE_DE_CONFIRMAR');
    expect(messages.create).not.toHaveBeenCalled();

    const done = await uc.confirmDraft(coupleActor, out.borradorId, {
      body: '¿A qué hora sale el autobús?',
    });
    expect(messages.create).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'novia' }),
      expect.objectContaining({
        weddingId: 'w1',
        body: '¿A qué hora sale el autobús?',
      }),
    );
    expect(done.status).toBe('DONE');
  });

  it('solo quien lo pidió confirma un borrador', async () => {
    const { uc, drafts } = setup(coupleActor);
    await uc.proposeMessage({
      userId: 'novia',
      agentCode: 'unaly-novios',
      args: { bodaId: 'w1', texto: 'Hola' },
    });
    await expect(
      uc.confirmDraft({ ...both, userId: 'otro' }, drafts[0].id, {}),
    ).rejects.toThrow('Ese borrador no existe.');
  });

  it('sin el perfil de la vista no consulta nada', async () => {
    const { uc } = setup(coupleActor);
    await expect(
      uc.searchWeddings({
        userId: 'novia',
        agentCode: 'unaly-organizador',
        args: {},
      }),
    ).rejects.toThrow(/no tiene acceso/);
  });
});
