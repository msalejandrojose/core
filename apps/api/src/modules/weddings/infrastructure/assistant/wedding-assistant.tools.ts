import { Injectable, type OnModuleInit } from '@nestjs/common';
import {
  AgentToolRegistry,
  type AgentTool,
  type AgentToolContext,
} from '../../../agents/application/tool-registry';
import {
  AssistantUseCases,
  type ToolCall,
} from '../../application/use-cases/assistant.use-cases';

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

/**
 * Registra las herramientas del asistente de Velada en el registro común de
 * agentes. Cada herramienta mira con qué agente se usa (organizador, finca o
 * novios) para ver solo lo de esa vista.
 */
@Injectable()
export class WeddingAssistantTools implements OnModuleInit {
  constructor(
    private readonly registry: AgentToolRegistry,
    private readonly assistant: AssistantUseCases,
  ) {}

  onModuleInit(): void {
    const call = (fn: (c: ToolCall) => Promise<unknown>): AgentTool['run'] => {
      return (args: Record<string, unknown>, ctx: AgentToolContext) =>
        fn({ ...ctx, args });
    };
    const a = this.assistant;
    const tools: AgentTool[] = [
      {
        code: 'bodas_buscar',
        label: 'Bodas · buscar bodas',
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
        label: 'Bodas · resumen de una boda',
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
        label: 'Bodas · pagos pendientes',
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
        label: 'Bodas · disponibilidad de fincas',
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
        label: 'Bodas · mensajes',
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
        label: 'Bodas · recordatorios',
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
        label: 'Bodas · proponer mensaje',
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
        label: 'Bodas · proponer recordatorio',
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
    ];
    for (const t of tools) this.registry.register(t);
  }
}
