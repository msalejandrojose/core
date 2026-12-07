import { randomUUID } from 'node:crypto';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { PrismaService } from '../infrastructure/database/prisma/prisma.service';
import {
  ASSISTANT_AGENTS,
  ASSISTANT_INSTRUCTIONS,
} from '../modules/weddings/domain/services/assistant';
import { WEDDING_ASSISTANT_TOOLS } from '../modules/weddings/infrastructure/assistant/wedding-assistant.tools';

// Seed idempotente de la herramienta de bodas (rama bodas-dev):
//   - Secciones de IAM `weddings` y `weddings.venues` (cuelgan de `root`, así
//     que el rol `admin` ya las tiene con ADMIN).
//   - Rol `organizador` (BACKOFFICE) con WRITE sobre `weddings`: el equipo de
//     la empresa organizadora. Las fincas NO llevan rol: su acceso es
//     `WeddingVenueMember`.
//   - Catálogos: paquetes, los 14 alérgenos de declaración obligatoria y las
//     categorías de proveedor.
//
// Se puede correr las veces que haga falta: crea lo que falta y no pisa lo
// que se haya editado desde el backoffice.

const SECTIONS = [
  { code: 'weddings', name: 'Bodas', parent: 'root' },
  { code: 'weddings.venues', name: 'Bodas · Fincas', parent: 'weddings' },
];

const PLANNER_ROLE = {
  code: 'organizador',
  name: 'Organizador de bodas',
  description:
    'Equipo de la empresa organizadora: ve y gestiona todas las bodas y fincas.',
};

const PACKS = [
  {
    code: 'esencial',
    name: 'Esencial',
    description: 'Coordinación del día y 3 reuniones de planificación.',
    priceCents: 290000,
    sortOrder: 1,
  },
  {
    code: 'premium',
    name: 'Premium',
    description:
      'Planificación completa, proveedores, app para la pareja y RSVP.',
    priceCents: 550000,
    sortOrder: 2,
  },
  {
    code: 'a-medida',
    name: 'A medida',
    description:
      'Para bodas de destino o de varios días. Precio según proyecto.',
    priceCents: 0,
    sortOrder: 3,
  },
];

// Reglamento (UE) 1169/2011, anexo II.
const ALLERGENS = [
  ['gluten', 'Gluten'],
  ['crustaceos', 'Crustáceos'],
  ['huevo', 'Huevo'],
  ['pescado', 'Pescado'],
  ['cacahuetes', 'Cacahuetes'],
  ['soja', 'Soja'],
  ['lacteos', 'Lácteos'],
  ['frutos-cascara', 'Frutos de cáscara'],
  ['apio', 'Apio'],
  ['mostaza', 'Mostaza'],
  ['sesamo', 'Sésamo'],
  ['sulfitos', 'Sulfitos'],
  ['altramuces', 'Altramuces'],
  ['moluscos', 'Moluscos'],
];

const SUPPLIER_CATEGORIES = [
  ['catering', 'Catering'],
  ['fotografia', 'Fotografía y vídeo'],
  ['flores', 'Flores y decoración'],
  ['musica', 'Música'],
  ['transporte', 'Transporte'],
  ['vestido', 'Vestido y traje'],
  ['belleza', 'Peluquería y maquillaje'],
  ['papeleria', 'Invitaciones y papelería'],
  ['tarta', 'Tarta y dulces'],
  ['alojamiento', 'Alojamiento'],
  ['otros', 'Otros'],
];

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['warn', 'error'],
  });
  const prisma = app.get(PrismaService);

  console.log('→ Secciones de bodas...');
  for (const s of SECTIONS) {
    const parent = await prisma.apiSection.findUnique({
      where: { code: s.parent },
    });
    if (!parent)
      throw new Error(`Falta la sección "${s.parent}". Corre antes seed-iam.`);
    const row = await prisma.apiSection.findUnique({ where: { code: s.code } });
    if (!row) {
      await prisma.apiSection.create({
        data: {
          id: randomUUID(),
          code: s.code,
          name: s.name,
          parentSectionId: parent.id,
        },
      });
      console.log(`  + ${s.code}`);
    }
  }

  console.log('→ Rol organizador...');
  let role = await prisma.userRole.findUnique({
    where: { code: PLANNER_ROLE.code },
  });
  if (!role) {
    role = await prisma.userRole.create({
      data: { id: randomUUID(), ...PLANNER_ROLE, scope: 'BACKOFFICE' },
    });
    console.log(`  + ${PLANNER_ROLE.code}`);
  }
  const weddings = await prisma.apiSection.findUniqueOrThrow({
    where: { code: 'weddings' },
  });
  await prisma.roleApiSectionPermission.upsert({
    where: {
      userRoleId_apiSectionId: {
        userRoleId: role.id,
        apiSectionId: weddings.id,
      },
    },
    create: {
      userRoleId: role.id,
      apiSectionId: weddings.id,
      permissionLevel: 'WRITE',
    },
    update: {},
  });

  console.log('→ Paquetes...');
  for (const p of PACKS) {
    const exists = await prisma.weddingPack.findUnique({
      where: { code: p.code },
    });
    if (!exists) {
      await prisma.weddingPack.create({ data: p });
      console.log(`  + ${p.code}`);
    }
  }

  console.log('→ Alérgenos...');
  for (const [i, [code, name]] of ALLERGENS.entries()) {
    await prisma.weddingAllergen.upsert({
      where: { code },
      create: { code, name, sortOrder: i + 1 },
      update: {},
    });
  }

  console.log('→ Categorías de proveedor...');
  for (const [i, [code, name]] of SUPPLIER_CATEGORIES.entries()) {
    await prisma.weddingSupplierCategory.upsert({
      where: { code },
      create: { code, name, sortOrder: i + 1 },
      update: {},
    });
  }

  console.log('→ Asistente de Velada...');
  await seedAssistants(prisma);

  console.log('✓ Seed de bodas completado.');
  await app.close();
}

bootstrap().catch((err) => {
  console.error(err);
  process.exit(1);
});

// Asistente: un agente por vista con las herramientas de bodas. Usa el
// modelo GPT-6.1 Terra si existe (lo crea seed-agents, que corre después en
// el despliegue); si aún no hay modelos, se crea en la siguiente pasada. Lo
// editado en el backoffice (instrucciones, modelo) no se pisa: solo se
// añaden las herramientas nuevas.
async function seedAssistants(prisma: PrismaService) {
  const model =
    (await prisma.aiModel.findUnique({
      where: { modelId: 'gpt-6.1-terra' },
    })) ??
    (await prisma.aiModel.findFirst({
      where: { enabled: true },
      orderBy: { sortOrder: 'asc' },
    }));
  const names = {
    PLANNER: 'Velada · organizador',
    VENUE: 'Velada · finca',
    COUPLE: 'Velada · novios',
  } as const;
  for (const view of ['PLANNER', 'VENUE', 'COUPLE'] as const) {
    const code = ASSISTANT_AGENTS[view];
    const tools = WEDDING_ASSISTANT_TOOLS.filter(
      (t) =>
        !(view === 'VENUE' && t === 'bodas_pagos_pendientes') &&
        !(view === 'COUPLE' && t === 'bodas_disponibilidad'),
    );
    const existing = await prisma.aiAgent.findUnique({ where: { code } });
    if (!existing) {
      if (!model) {
        console.log(`  · ${code}: sin modelos de IA todavía, se crea luego`);
        continue;
      }
      const tono = await prisma.aiSkill.findUnique({ where: { code: 'tono' } });
      await prisma.aiAgent.create({
        data: {
          code,
          name: names[view],
          description: 'Asistente de la herramienta de bodas.',
          instructions: ASSISTANT_INSTRUCTIONS[view],
          modelId: model.id,
          reasoningEffort: 'low',
          maxOutputTokens: 1500,
          tools: tools.join(','),
          ...(tono ? { skills: { create: [{ skillId: tono.id }] } } : {}),
        },
      });
      console.log(`  + ${code}`);
      continue;
    }
    const current = existing.tools.split(',').filter(Boolean);
    const missing = tools.filter((t) => !current.includes(t));
    if (missing.length) {
      await prisma.aiAgent.update({
        where: { id: existing.id },
        data: { tools: [...current, ...missing].join(',') },
      });
      console.log(`  ~ ${code}: +${missing.length} herramientas`);
    }
  }
}
