import { Injectable } from '@nestjs/common';

/** Lo que se haría de verdad, para enseñarlo en la zona de prueba. */
export interface ActionPreview {
  title: string;
  lines: string[];
}

export interface AgentToolContext {
  /** `null` si pregunta alguien sin cuenta desde la web pública. */
  userId: string | null;
  timeZone: string;
  /** Agente que la usa. */
  agentCode?: string;
  /** Quién usa el agente: decide qué puede ver la herramienta. */
  audience?: string | null;
  /** Conversación en curso (p. ej. para dejar borradores ligados a ella). */
  conversationId?: string;
  /**
   * Prueba desde el panel: no se guarda ni se envía nada. Lo que se propondría
   * se apunta en `previews`, y `sampleId` es el dato de ejemplo que se usa.
   */
  test?: { sampleId: string | null; previews: ActionPreview[] };
  /**
   * Conversación de fuera de la app (p. ej. Instagram). Aquí apuntan las
   * herramientas que no hay que contestar o que le toca a una persona.
   */
  channel?: ChannelOutcome;
}

export interface ChannelOutcome {
  /** Por qué le toca a una persona. */
  handoff: string | null;
  /** No hace falta contestar. */
  silent: boolean;
}

/** Grupo de herramientas con el que se enseñan en el panel. */
export interface AgentConnector {
  code: string;
  label: string;
  description: string;
}

/** Tipo de persona que puede usar un agente, con sus pantallas. */
export interface AgentAudience {
  code: string;
  label: string;
  placements: { code: string; label: string }[];
  /** Se usa sin cuenta, desde la web pública. */
  open?: boolean;
  /** ¿Esta persona es de este público? */
  includes(userId: string): Promise<boolean>;
}

/**
 * Herramienta que un agente puede usar. La aportan otros módulos (cada proyecto
 * registra las suyas al arrancar): el módulo de agentes no sabe nada de
 * comidas ni entrenos.
 */
export interface AgentTool {
  /** Código único, p. ej. `crm_find_contact`. Es el nombre que ve el modelo. */
  code: string;
  /** Nombre corto para el backoffice. */
  label: string;
  /** Qué hace y cuándo usarla (lo lee el modelo). */
  description: string;
  /** JSON Schema de los argumentos. */
  parameters: Record<string, unknown>;
  connector?: string;
  /**
   * Qué públicos la pueden usar y quién confirma lo que propone (`null` si
   * solo consulta). Sin esto, la puede usar cualquier agente.
   */
  audiences?: Record<string, { confirms: string | null }>;
  /** Por qué no está para un público, para explicarlo en el panel. */
  blocked?: Record<string, string>;
  run(args: Record<string, unknown>, ctx: AgentToolContext): Promise<unknown>;
}

/** ¿Un agente de este público puede usar la herramienta? */
export function toolAllowed(
  tool: Pick<AgentTool, 'audiences'>,
  audience: string | null,
): boolean {
  if (!tool.audiences) return true;
  return audience !== null && Object.hasOwn(tool.audiences, audience);
}

@Injectable()
export class AgentToolRegistry {
  private readonly tools = new Map<string, AgentTool>();
  private readonly connectorMap = new Map<string, AgentConnector>();
  private readonly audienceMap = new Map<string, AgentAudience>();

  register(tool: AgentTool): void {
    this.tools.set(tool.code, tool);
  }

  registerConnector(connector: AgentConnector): void {
    this.connectorMap.set(connector.code, connector);
  }

  registerAudience(audience: AgentAudience): void {
    this.audienceMap.set(audience.code, audience);
  }

  get(code: string): AgentTool | undefined {
    return this.tools.get(code);
  }

  audience(code: string): AgentAudience | undefined {
    return this.audienceMap.get(code);
  }

  audiences(): AgentAudience[] {
    return [...this.audienceMap.values()];
  }

  /** En el orden en que se registraron. */
  connectors(): (AgentConnector & { tools: AgentTool[] })[] {
    const tools = [...this.tools.values()];
    return [...this.connectorMap.values()].map((c) => ({
      ...c,
      tools: tools.filter((t) => t.connector === c.code),
    }));
  }

  list(): AgentTool[] {
    return [...this.tools.values()].sort((a, b) =>
      a.code.localeCompare(b.code),
    );
  }
}
