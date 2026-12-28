import { Injectable, type OnModuleInit } from '@nestjs/common';
import {
  AgentToolRegistry,
  type AgentTool,
  type AgentToolContext,
} from '../../../agents/application/tool-registry';
import { AgentConnectorsUseCases } from '../../application/use-cases/agent-connectors.use-cases';
import type { ToolCall } from '../../application/use-cases/assistant-scope';
import { AssistantUseCases } from '../../application/use-cases/assistant.use-cases';
import { WeddingActorResolver } from '../../application/use-cases/wedding-actor.resolver';
import { CATERER_ACCOUNTS } from '../../domain/services/active-roles';
import {
  AGENT_AUDIENCES,
  type AgentAudienceCode,
} from '../../domain/services/assistant';
import { profilesOf } from '../../domain/services/wedding-actor';

/** Códigos de las herramientas de bodas (para el seed de los agentes). */
export const WEDDING_ASSISTANT_TOOLS = [
  'bodas_buscar',
  'bodas_resumen',
  'bodas_pagos_pendientes',
  'bodas_disponibilidad',
  'bodas_mensajes',
  'bodas_recordatorios',
  'bodas_proponer_mensaje',
  'bodas_proponer_recordatorio',
] as const;

type Access = Partial<Record<AgentAudienceCode, { confirms: string | null }>>;

/** En el orden en que salen en el panel. */
const CONNECTORS = [
  {
    code: 'prices',
    label: 'Precios',
    description: 'Lo que cuesta cada partida de la boda y pedir presupuestos.',
  },
  {
    code: 'agenda',
    label: 'Agenda',
    description: 'Pruebas de menú y visitas a la finca, en sus huecos libres.',
  },
  {
    code: 'kitchen',
    label: 'Menús y alergias',
    description: 'Lo que necesita cocina, en números y sin nombres.',
  },
  {
    code: 'leads',
    label: 'Interesados',
    description: 'Parejas que preguntan en la web y aún no son clientes.',
  },
  {
    code: 'weddings',
    label: 'Bodas',
    description: 'Fechas, invitados, tareas, pagos y fincas libres.',
  },
  {
    code: 'messages',
    label: 'Mensajes',
    description: 'Leer las conversaciones y preparar respuestas.',
  },
  {
    code: 'reminders',
    label: 'Recordatorios',
    description: 'Lo que hay pendiente y apuntar algo nuevo.',
  },
];

/** Solo consulta, para estos públicos. */
const reads = (...who: AgentAudienceCode[]): Access =>
  Object.fromEntries(who.map((w) => [w, { confirms: null }]));

const VIEWS = ['PLANNER', 'VENUE', 'COUPLE'] as const;

const NO_BUDGET = {
  VENUE: 'La finca no ve presupuestos',
  CATERER: 'El catering no ve presupuestos',
  PUBLIC: 'En la web no se ven datos de ninguna boda',
};
const NO_WEDDINGS = { PUBLIC: 'En la web no se ven datos de ninguna boda' };
const ONLY_CATERER = {
  ...NO_WEDDINGS,
  COUPLE: 'Es la vista de cocina del catering',
  VENUE: 'Es la vista de cocina del catering',
  PLANNER: 'Es la vista de cocina del catering',
};
const CATERER_KITCHEN = 'El catering lo ve en Menús y alergias';
const ONLY_PUBLIC = {
  COUPLE: 'Solo para quien aún no tiene cuenta',
  VENUE: 'Solo para quien aún no tiene cuenta',
  CATERER: 'Solo para quien aún no tiene cuenta',
  PLANNER: 'Solo para quien aún no tiene cuenta',
};

const WEDDING_ID = {
  type: 'string',
  description: 'La boda. Con los novios no hace falta: es la suya.',
};
const APPOINTMENT_KIND = {
  type: 'string',
  enum: ['PRUEBA_DE_MENU', 'VISITA'],
  description:
    'Prueba de menú (con el catering o la finca) o visita a la finca. En la web, solo VISITA.',
};
const VENUE_ID = {
  type: 'string',
  description: 'Solo en la web pública: la finca, de fincas_buscar.',
};

/**
 * Registra en el registro común de agentes quién puede usar uno en Unaly y
 * qué se le puede dar, por conectores. Cada herramienta mira quién usa el
 * agente (`audience`) para ver solo lo de esa persona.
 */
@Injectable()
export class WeddingAssistantTools implements OnModuleInit {
  constructor(
    private readonly registry: AgentToolRegistry,
    private readonly assistant: AssistantUseCases,
    private readonly connectors: AgentConnectorsUseCases,
    private readonly actors: WeddingActorResolver,
  ) {}

  onModuleInit(): void {
    const call = (fn: (c: ToolCall) => Promise<unknown>): AgentTool['run'] => {
      return (args: Record<string, unknown>, ctx: AgentToolContext) =>
        fn({ ...ctx, args });
    };
    const a = this.assistant;
    const k = this.connectors;
    for (const who of AGENT_AUDIENCES) {
      if (who.code === 'CATERER' && !CATERER_ACCOUNTS) continue;
      this.registry.registerAudience({
        ...who,
        open: who.code === 'PUBLIC',
        includes: async (userId) =>
          (profilesOf(await this.actors.resolve(userId)) as string[]).includes(
            who.code,
          ),
      });
    }
    for (const c of CONNECTORS) this.registry.registerConnector(c);
    const tools: AgentTool[] = [
      {
        code: 'bodas_buscar',
        connector: 'weddings',
        label: 'Buscar bodas',
        audiences: reads(...VIEWS),
        blocked: { ...NO_WEDDINGS, CATERER: CATERER_KITCHEN },
        description:
          'Lista las bodas que ve la persona (no canceladas), por defecto de hoy en adelante, con fecha, finca e invitados confirmados. Úsala para encontrar el bodaId de una pareja o para ver qué bodas hay en unas fechas.',
        parameters: {
          type: 'object',
          properties: {
            texto: {
              type: 'string',
              description: 'Nombre de la pareja o de la finca.',
            },
            desde: { type: 'string', description: 'AAAA-MM-DD' },
            hasta: { type: 'string', description: 'AAAA-MM-DD' },
            limite: { type: 'integer', description: 'Máximo 50.' },
          },
          additionalProperties: false,
        },
        run: call((c) => a.searchWeddings(c)),
      },
      {
        code: 'bodas_resumen',
        connector: 'weddings',
        label: 'Ver cómo va una boda',
        audiences: reads(...VIEWS),
        blocked: { ...NO_WEDDINGS, CATERER: CATERER_KITCHEN },
        description:
          'Estado de una boda: días que faltan, invitados (confirmados, pendientes, niños), menús y alergias, tareas abiertas, cronograma y, si la vista lo permite, pagos pendientes y firmas pendientes.',
        parameters: {
          type: 'object',
          properties: { bodaId: { type: 'string' } },
          required: ['bodaId'],
          additionalProperties: false,
        },
        run: call((c) => a.weddingSummary(c)),
      },
      {
        code: 'bodas_pagos_pendientes',
        connector: 'weddings',
        label: 'Ver los pagos pendientes',
        audiences: reads('PLANNER', 'COUPLE'),
        blocked: NO_BUDGET,
        description:
          'Pagos sin pagar (incluidos los vencidos) hasta una fecha (por defecto, fin de mes), de todas las bodas visibles o de una. La finca no tiene acceso.',
        parameters: {
          type: 'object',
          properties: {
            desde: { type: 'string', description: 'AAAA-MM-DD' },
            hasta: { type: 'string', description: 'AAAA-MM-DD' },
            bodaId: { type: 'string' },
          },
          additionalProperties: false,
        },
        run: call((c) => a.pendingPayments(c)),
      },
      {
        code: 'bodas_disponibilidad',
        connector: 'weddings',
        label: 'Ver qué fincas están libres',
        audiences: reads('PLANNER', 'VENUE'),
        blocked: {
          ...NO_WEDDINGS,
          COUPLE: 'Los novios ya tienen finca',
          CATERER: 'El catering no lleva las fincas',
        },
        description:
          'Qué fincas tienen libre un día (organizador: todas; finca: las suyas) y si caben los invitados.',
        parameters: {
          type: 'object',
          properties: {
            fecha: { type: 'string', description: 'AAAA-MM-DD' },
            invitados: { type: 'integer' },
          },
          required: ['fecha'],
          additionalProperties: false,
        },
        run: call((c) => a.availability(c)),
      },
      {
        code: 'bodas_mensajes',
        connector: 'messages',
        label: 'Leer los mensajes',
        audiences: reads(...VIEWS, 'CATERER'),
        blocked: NO_WEDDINGS,
        description:
          'Conversaciones de la persona con su último mensaje. Por defecto solo las que tienen mensajes sin leer. Da el hiloId para contestar.',
        parameters: {
          type: 'object',
          properties: {
            soloSinLeer: { type: 'boolean' },
            bodaId: { type: 'string' },
          },
          additionalProperties: false,
        },
        run: call((c) => a.unreadMessages(c)),
      },
      {
        code: 'bodas_recordatorios',
        connector: 'reminders',
        label: 'Ver los recordatorios',
        audiences: reads(...VIEWS),
        blocked: {
          ...NO_WEDDINGS,
          CATERER: 'El catering no tiene recordatorios',
        },
        description:
          'Recordatorios pendientes de la persona y avisos automáticos (pagos que vencen, firmas, RSVP).',
        parameters: {
          type: 'object',
          properties: {},
          additionalProperties: false,
        },
        run: call((c) => a.myReminders(c)),
      },
      {
        code: 'bodas_proponer_mensaje',
        connector: 'messages',
        label: 'Preparar un mensaje',
        audiences: {
          PLANNER: { confirms: 'la organización' },
          VENUE: { confirms: 'la finca' },
          COUPLE: { confirms: 'la pareja' },
          CATERER: { confirms: 'el catering' },
        },
        blocked: NO_WEDDINGS,
        description:
          'Prepara un mensaje para que la persona lo revise y lo envíe. NO lo envía. Con hiloId contesta en esa conversación; si no, abre una nueva en la boda (bodaId) con quien diga "para": NOVIOS, FINCA, NOVIOS_Y_FINCA u ORGANIZACION (la finca y los novios siempre escriben a la organización).',
        parameters: {
          type: 'object',
          properties: {
            hiloId: { type: 'string' },
            bodaId: { type: 'string' },
            para: {
              type: 'string',
              enum: ['NOVIOS', 'FINCA', 'NOVIOS_Y_FINCA', 'ORGANIZACION'],
            },
            asunto: { type: 'string' },
            texto: {
              type: 'string',
              description: 'El mensaje completo, listo para enviar.',
            },
          },
          required: ['texto'],
          additionalProperties: false,
        },
        run: call((c) => a.proposeMessage(c)),
      },
      {
        code: 'bodas_proponer_recordatorio',
        connector: 'reminders',
        label: 'Apuntar un recordatorio',
        audiences: {
          PLANNER: { confirms: 'la organización' },
          VENUE: { confirms: 'la finca' },
          COUPLE: { confirms: 'la pareja' },
        },
        blocked: {
          ...NO_WEDDINGS,
          CATERER: 'El catering no tiene recordatorios',
        },
        description:
          'Prepara un recordatorio para que la persona lo guarde. NO lo guarda. "para": YO (por defecto), NOVIOS o FINCA (estos dos necesitan bodaId).',
        parameters: {
          type: 'object',
          properties: {
            titulo: { type: 'string' },
            cuando: {
              type: 'string',
              description: 'AAAA-MM-DDTHH:mm en hora local de la persona.',
            },
            bodaId: { type: 'string' },
            para: { type: 'string', enum: ['YO', 'NOVIOS', 'FINCA'] },
          },
          required: ['titulo', 'cuando'],
          additionalProperties: false,
        },
        run: call((c) => a.proposeReminder(c)),
      },
      {
        code: 'precios_buscar',
        connector: 'prices',
        label: 'Buscar lo que cuesta algo',
        audiences: reads('PLANNER', 'COUPLE'),
        blocked: NO_BUDGET,
        description:
          'Precios de la boda: por partida (flores, música, catering…), lo previsto y los presupuestos recibidos con su proveedor. Sin texto, todas las partidas. Da el partidaId para comparar.',
        parameters: {
          type: 'object',
          properties: {
            bodaId: WEDDING_ID,
            texto: {
              type: 'string',
              description: 'Una palabra: partida, categoría o proveedor.',
            },
          },
          additionalProperties: false,
        },
        run: call((c) => k.searchPrices(c)),
      },
      {
        code: 'precios_comparar',
        connector: 'prices',
        label: 'Comparar presupuestos',
        audiences: reads('PLANNER', 'COUPLE'),
        blocked: NO_BUDGET,
        description:
          'Compara los presupuestos de una partida, del más barato al más caro, con lo que incluye cada uno y la diferencia con lo previsto.',
        parameters: {
          type: 'object',
          properties: { bodaId: WEDDING_ID, partidaId: { type: 'string' } },
          required: ['partidaId'],
          additionalProperties: false,
        },
        run: call((c) => k.comparePrices(c)),
      },
      {
        code: 'precios_pedir_presupuesto',
        connector: 'prices',
        label: 'Pedir un presupuesto',
        audiences: {
          PLANNER: { confirms: 'la organización' },
          COUPLE: { confirms: 'la pareja' },
        },
        blocked: NO_BUDGET,
        description:
          'Prepara la petición de un presupuesto para que la persona la revise y la envíe. NO la envía. La de los novios va a la organización como mensaje; la de la organización, por email a un proveedor de su agenda.',
        parameters: {
          type: 'object',
          properties: {
            bodaId: WEDDING_ID,
            proveedor: {
              type: 'string',
              description: 'Solo la organización: nombre del proveedor.',
            },
            texto: {
              type: 'string',
              description:
                'La petición completa. A un proveedor, solo lo que necesita para dar precio.',
            },
          },
          required: ['texto'],
          additionalProperties: false,
        },
        run: call((c) =>
          c.audience === 'COUPLE'
            ? a.proposeMessage({
                ...c,
                args: {
                  bodaId: c.args.bodaId,
                  asunto: 'Petición de presupuesto',
                  texto: c.args.texto,
                },
              })
            : k.askQuote(c),
        ),
      },
      {
        code: 'agenda_huecos',
        connector: 'agenda',
        label: 'Ver huecos libres',
        audiences: reads(...VIEWS, 'CATERER', 'PUBLIC'),
        description:
          'Huecos libres para una prueba de menú o una visita a la finca. Úsala siempre antes de proponer una cita.',
        parameters: {
          type: 'object',
          properties: {
            tipo: APPOINTMENT_KIND,
            bodaId: WEDDING_ID,
            fincaId: VENUE_ID,
            desde: { type: 'string', description: 'AAAA-MM-DD' },
            hasta: { type: 'string', description: 'AAAA-MM-DD' },
          },
          required: ['tipo'],
          additionalProperties: false,
        },
        run: call((c) => k.freeSlots(c)),
      },
      {
        code: 'agenda_proponer_cita',
        connector: 'agenda',
        label: 'Reservar una cita',
        audiences: {
          PLANNER: { confirms: 'la organización y quien la recibe' },
          VENUE: { confirms: 'la finca' },
          COUPLE: { confirms: 'la pareja y quien la recibe' },
          CATERER: { confirms: 'el catering' },
          PUBLIC: { confirms: 'la pareja y la finca' },
        },
        description:
          'Prepara una cita con una a tres horas de agenda_huecos para que la persona elija una y la pida. NO la reserva.',
        parameters: {
          type: 'object',
          properties: {
            tipo: APPOINTMENT_KIND,
            bodaId: WEDDING_ID,
            fincaId: VENUE_ID,
            opciones: {
              type: 'array',
              items: { type: 'string' },
              description: 'Valores «opcion» de agenda_huecos, de uno a tres.',
            },
            personas: { type: 'integer' },
          },
          required: ['tipo', 'opciones'],
          additionalProperties: false,
        },
        run: call((c) => k.proposeAppointment(c)),
      },
      {
        code: 'cocina_bodas',
        connector: 'kitchen',
        label: 'Ver las próximas bodas',
        audiences: reads('CATERER'),
        blocked: ONLY_CATERER,
        description:
          'Próximas bodas del catering con comensales y cuántas personas tienen alergias. Da el bodaId.',
        parameters: {
          type: 'object',
          properties: {},
          additionalProperties: false,
        },
        run: call((c) => k.kitchenWeddings(c)),
      },
      {
        code: 'cocina_ficha',
        connector: 'kitchen',
        label: 'Ver menús y alergias de una boda',
        audiences: reads('CATERER'),
        blocked: ONLY_CATERER,
        description:
          'Menús con sus alérgenos, alergias y dietas en total y por mesa, comensales y horarios de una boda. Solo recuentos, sin nombres.',
        parameters: {
          type: 'object',
          properties: { bodaId: { type: 'string' } },
          required: ['bodaId'],
          additionalProperties: false,
        },
        run: call((c) => k.kitchenSheet(c)),
      },
      {
        code: 'fincas_buscar',
        connector: 'leads',
        label: 'Buscar fincas',
        audiences: reads('PUBLIC'),
        blocked: ONLY_PUBLIC,
        description:
          'Fincas de Unaly con su localidad y aforo, y si están libres una fecha. Da el fincaId para pedir una visita.',
        parameters: {
          type: 'object',
          properties: {
            zona: { type: 'string', description: 'Localidad o nombre.' },
            invitados: { type: 'integer' },
            fecha: { type: 'string', description: 'AAAA-MM-DD' },
          },
          additionalProperties: false,
        },
        run: call((c) => k.searchVenues(c)),
      },
      {
        code: 'interesados_proponer_contacto',
        connector: 'leads',
        label: 'Guardar los datos de contacto',
        audiences: { PUBLIC: { confirms: 'la pareja' } },
        blocked: ONLY_PUBLIC,
        description:
          'Prepara una tarjeta para que la pareja deje su email y la llamemos, con lo que ya haya contado. NO guarda nada. No pidas el email en el chat.',
        parameters: {
          type: 'object',
          properties: {
            nombre: { type: 'string' },
            fecha: { type: 'string' },
            invitados: { type: 'integer' },
            zona: { type: 'string' },
            notas: { type: 'string' },
          },
          additionalProperties: false,
        },
        run: call((c) => k.proposeContact(c)),
      },
    ];
    for (const t of tools) this.registry.register(t);
  }
}
