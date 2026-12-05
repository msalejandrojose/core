import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { PrismaService } from '../infrastructure/database/prisma/prisma.service';

/**
 * Carga inicial de los agentes de IA: modelos de OpenAI de GPT-6 Luna en
 * adelante con su precio estándar (USD por millón de tokens, contexto ≤272K,
 * según la página de precios de OpenAI en noviembre de 2026), una skill y un
 * agente de ejemplo. Idempotente: los modelos actualizan precio y esfuerzos; las
 * skills y el agente solo se crean si no existen (lo que se edite en el
 * backoffice no se pisa).
 */

const MODELS = [
  {
    modelId: 'gpt-6-luna',
    label: 'GPT-6 Luna',
    input: 0.1,
    cached: 0.01,
    output: 0.5,
    efforts: 'none,low,medium,high,xhigh,max',
    order: 0,
  },
  {
    modelId: 'gpt-6.1-terra',
    label: 'GPT-6.1 Terra',
    input: 1,
    cached: 0.05,
    output: 5,
    efforts: 'none,low,medium,high,xhigh,max',
    order: 1,
  },
  {
    modelId: 'gpt-6.1-sol',
    label: 'GPT-6.1 Sol',
    input: 2,
    cached: 0.1,
    output: 10,
    efforts: 'low,medium,high,xhigh,max',
    order: 2,
  },
  {
    modelId: 'gpt-6-astra',
    label: 'GPT-6 Astra',
    input: 10,
    cached: 1,
    output: 50,
    efforts: 'low,medium,high,xhigh,max',
    order: 3,
  },
];

// Skill de ejemplo: el tono por defecto. Cada proyecto añade las suyas (y las
// herramientas que registre su módulo) en su propio seed o desde el backoffice.
const SKILLS = [
  {
    code: 'tono',
    name: 'Tono',
    description: 'Cómo habla el asistente.',
    instructions: [
      'Habla en español de España, cercano y directo.',
      'Respuestas cortas (3-6 frases) salvo que te pidan detalle. Sin listas largas.',
      'Si no tienes el dato, dilo; no te inventes cifras.',
    ].join('\n'),
  },
];

// Agente de ejemplo sin herramientas: sirve para probar el chat y el registro
// de consumo nada más desplegar. Los proyectos crean los suyos (con sus
// herramientas) en su seed o desde Backoffice › Agentes de IA.
const ASSISTANT = {
  code: 'asistente',
  name: 'Asistente',
  description: 'Agente de ejemplo, sin herramientas.',
  instructions:
    'Eres el asistente de la app. Responde a lo que te pregunten con lo que sabes; no tienes acceso a los datos de la persona.',
  model: 'gpt-6-luna',
  effort: 'low',
  maxOutputTokens: 1200,
  tools: [] as string[],
  skills: ['tono'],
};

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  const prisma = app.get(PrismaService);

  for (const m of MODELS) {
    const values = {
      provider: 'OPENAI',
      label: m.label,
      inputPricePerM: m.input,
      cachedInputPricePerM: m.cached,
      outputPricePerM: m.output,
      efforts: m.efforts,
      sortOrder: m.order,
    };
    await prisma.aiModel.upsert({
      where: { modelId: m.modelId },
      update: values,
      create: { modelId: m.modelId, ...values },
    });
  }
  console.log(`✔ ${MODELS.length} modelos de IA`);

  for (const s of SKILLS) {
    await prisma.aiSkill.upsert({
      where: { code: s.code },
      update: {},
      create: { ...s, enabled: true },
    });
  }
  console.log(`✔ ${SKILLS.length} skills`);

  const existing = await prisma.aiAgent.findUnique({
    where: { code: ASSISTANT.code },
  });
  if (!existing) {
    const model = await prisma.aiModel.findUniqueOrThrow({
      where: { modelId: ASSISTANT.model },
    });
    const skills = await prisma.aiSkill.findMany({
      where: { code: { in: ASSISTANT.skills } },
    });
    await prisma.aiAgent.create({
      data: {
        code: ASSISTANT.code,
        name: ASSISTANT.name,
        description: ASSISTANT.description,
        instructions: ASSISTANT.instructions,
        modelId: model.id,
        reasoningEffort: ASSISTANT.effort,
        maxOutputTokens: ASSISTANT.maxOutputTokens,
        tools: ASSISTANT.tools.join(','),
        skills: { create: skills.map((s) => ({ skillId: s.id })) },
      },
    });
    console.log('✔ agente asistente creado');
  } else {
    // Lo editado en el backoffice se respeta: solo se añaden las herramientas y
    // skills nuevas de este seed que el agente aún no tenga.
    const current = (existing.tools ?? '').split(',').filter(Boolean);
    const missing = ASSISTANT.tools.filter((t) => !current.includes(t));
    if (missing.length) {
      await prisma.aiAgent.update({
        where: { id: existing.id },
        data: { tools: [...current, ...missing].join(',') },
      });
    }
    const linked = await prisma.aiAgentSkill.findMany({
      where: { agentId: existing.id },
      select: { skillId: true },
    });
    const skills = await prisma.aiSkill.findMany({
      where: {
        code: { in: ASSISTANT.skills },
        id: { notIn: linked.map((l) => l.skillId) },
      },
    });
    if (skills.length) {
      await prisma.aiAgentSkill.createMany({
        data: skills.map((sk) => ({ agentId: existing.id, skillId: sk.id })),
      });
    }
    console.log(
      `· agente asistente ya existe: +${missing.length} herramientas, +${skills.length} skills`,
    );
  }

  await app.close();
}

bootstrap().catch((err) => {
  console.error(err);
  process.exit(1);
});
