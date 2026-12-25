import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AiAgent, AiModel, AiSkill } from '../../domain/agents';
import {
  AGENTS_REPOSITORY,
  type AgentData,
  type AgentsRepositoryPort,
  type ModelPatch,
  type SkillData,
  type UsageFilter,
} from '../ports/agents-repository.port';
import { AgentToolRegistry, toolAllowed } from '../tool-registry';

/** Sin público ni pantallas, se quedan como estaban. */
export type AgentInput = Omit<AgentData, 'audience' | 'placements'> &
  Partial<Pick<AgentData, 'audience' | 'placements'>>;

/**
 * Lo que se configura desde el backoffice: precios de los modelos, skills,
 * agentes y el consumo. Valida lo que la base de datos no puede: que el
 * esfuerzo lo admita el modelo y que las herramientas existan.
 */
@Injectable()
export class AgentsAdminUseCases {
  constructor(
    @Inject(AGENTS_REPOSITORY)
    private readonly repo: AgentsRepositoryPort,
    private readonly registry: AgentToolRegistry,
  ) {}

  listModels(): Promise<AiModel[]> {
    return this.repo.listModels();
  }

  async updateModel(id: string, patch: ModelPatch): Promise<AiModel> {
    const model = await this.repo.updateModel(id, patch);
    if (!model) throw new NotFoundException('AI_MODEL_NOT_FOUND');
    return model;
  }

  listSkills(): Promise<AiSkill[]> {
    return this.repo.listSkills();
  }

  createSkill(data: SkillData): Promise<AiSkill> {
    return this.repo.createSkill(data);
  }

  async updateSkill(id: string, data: SkillData): Promise<AiSkill> {
    const skill = await this.repo.updateSkill(id, data);
    if (!skill) throw new NotFoundException('AI_SKILL_NOT_FOUND');
    return skill;
  }

  async deleteSkill(id: string): Promise<void> {
    if (!(await this.repo.deleteSkill(id)))
      throw new NotFoundException('AI_SKILL_NOT_FOUND');
  }

  listTools() {
    return this.registry.list().map((t) => ({
      code: t.code,
      label: t.label,
      description: t.description,
    }));
  }

  /** Quién puede usar un agente y qué se le puede dar, para el panel. */
  catalog() {
    return {
      audiences: this.registry.audiences(),
      connectors: this.registry.connectors(),
    };
  }

  listAgents(): Promise<AiAgent[]> {
    return this.repo.listAgents();
  }

  async getAgent(id: string): Promise<AiAgent> {
    const agent = await this.repo.findAgent(id);
    if (!agent) throw new NotFoundException('AGENT_NOT_FOUND');
    return agent;
  }

  async createAgent(input: AgentInput): Promise<AiAgent> {
    const data = { ...input, ...access(input) };
    await this.validate(data);
    if (await this.repo.findAgentByCode(data.code))
      throw new BadRequestException('Ya hay un agente con ese código.');
    return this.repo.createAgent(data);
  }

  async updateAgent(id: string, input: AgentInput): Promise<AiAgent> {
    const current = await this.getAgent(id);
    const data = { ...input, ...access(input, current) };
    await this.validate(data);
    const agent = await this.repo.updateAgent(id, data);
    if (!agent) throw new NotFoundException('AGENT_NOT_FOUND');
    return agent;
  }

  /** Encender o apagar: deja de salir en la app en el momento. */
  async setEnabled(id: string, enabled: boolean): Promise<AiAgent> {
    const agent = await this.repo.setAgentEnabled(id, enabled);
    if (!agent) throw new NotFoundException('AGENT_NOT_FOUND');
    return agent;
  }

  async usage(filter: UsageFilter, page: number, limit: number) {
    const [list, totals, byAgent] = await Promise.all([
      this.repo.listRequests(filter, page, limit),
      this.repo.usageTotals(filter),
      this.repo.usageByAgent(filter),
    ]);
    return { ...list, totals, byAgent };
  }

  /** Lo que hay en pantalla, completo y válido, para probarlo sin guardar. */
  async prepareTest(id: string | null, input: AgentInput): Promise<AgentData> {
    const current = id ? await this.getAgent(id) : undefined;
    const data = { ...input, ...access(input, current) };
    await this.validate(data);
    return data;
  }

  private async validate(data: AgentData): Promise<void> {
    const model = await this.repo.findModel(data.modelId);
    if (!model) throw new BadRequestException('AI_MODEL_NOT_FOUND');
    if (model.efforts.length && !model.efforts.includes(data.reasoningEffort)) {
      throw new BadRequestException(
        `El modelo ${model.label} admite estos esfuerzos: ${model.efforts.join(', ')}.`,
      );
    }
    const unknown = data.tools.filter((t) => !this.registry.get(t));
    if (unknown.length)
      throw new BadRequestException(
        `Herramientas desconocidas: ${unknown.join(', ')}`,
      );
    const audience =
      data.audience === null ? null : this.registry.audience(data.audience);
    if (audience === undefined)
      throw new BadRequestException('No existe ese tipo de persona.');
    const places = new Set(audience?.placements.map((p) => p.code));
    if (data.placements.some((p) => !places.has(p)))
      throw new BadRequestException(
        'El agente no puede aparecer en esa pantalla.',
      );
    const denied = data.tools.filter(
      (t) => !toolAllowed(this.registry.get(t)!, data.audience),
    );
    if (denied.length)
      throw new BadRequestException(
        `Quien usa este agente no puede ver: ${denied
          .map((t) => this.registry.get(t)!.label)
          .join(', ')}.`,
      );
  }
}

function access(
  input: AgentInput,
  current?: AiAgent,
): Pick<AgentData, 'audience' | 'placements'> {
  return {
    audience:
      input.audience === undefined
        ? (current?.audience ?? null)
        : input.audience,
    placements: input.placements ?? current?.placements ?? [],
  };
}
