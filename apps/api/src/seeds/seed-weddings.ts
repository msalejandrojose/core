import { randomUUID } from 'node:crypto';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { PrismaService } from '../infrastructure/database/prisma/prisma.service';
import {
  ASSISTANT_AGENTS,
  ASSISTANT_INSTRUCTIONS,
} from '../modules/weddings/domain/services/assistant';
import {
  roleSectionLevels,
  TEAM_ROLES,
} from '../modules/weddings/domain/services/team';
import { WEDDING_SPECIALS } from '../modules/weddings/domain/services/specials';
import { WEDDING_ASSISTANT_TOOLS } from '../modules/weddings/infrastructure/assistant/wedding-assistant.tools';
import { seedSpecials } from './special-sections';
import { WEDDING_AGENTS, WEDDING_SKILLS } from './wedding-agents';

// Seed idempotente de la herramienta de bodas (rama bodas-dev):
//   - Secciones de IAM `weddings` y `weddings.venues` (cuelgan de `root`, así
//     que el rol `admin` ya las tiene con ADMIN).
//   - Subsecciones por área (`weddings.guests`, `.finance`, `.messages`,
//     `.team`, `.all`) y los cuatro roles del equipo (domain/services/team.ts):
//     `organizador` (Administrador), `bodas-coordinacion`, `bodas-finanzas` y
//     `bodas-colaborador`. Las fincas NO llevan rol: su acceso es
//     `WeddingVenueMember`.
//   - Catálogos: paquetes, los 14 alérgenos de declaración obligatoria y las
//     categorías de proveedor.
//
// Se puede correr las veces que haga falta: crea lo que falta y no pisa lo
// que se haya editado desde el backoffice.

const SECTIONS = [
  { code: 'weddings', name: 'Bodas', parent: 'root' },
  { code: 'weddings.venues', name: 'Bodas · Fincas', parent: 'weddings' },
  {
    code: 'weddings.guests',
    name: 'Bodas · Invitados y mesas',
    parent: 'weddings',
  },
  {
    code: 'weddings.finance',
    name: 'Bodas · Presupuestos, pagos y facturas',
    parent: 'weddings',
  },
  { code: 'weddings.messages', name: 'Bodas · Mensajes', parent: 'weddings' },
  { code: 'weddings.team', name: 'Bodas · Equipo', parent: 'weddings' },
  {
    code: 'weddings.all',
    name: 'Bodas · Ver todas (no solo las suyas)',
    parent: 'weddings',
  },
];

/** Nombre que tenía el rol `organizador` antes de los cuatro roles. */
const OLD_PLANNER_NAME = 'Organizador de bodas';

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

  await seedSpecials(prisma, WEDDING_SPECIALS);

  console.log('→ Roles del equipo...');
  for (const def of TEAM_ROLES) {
    let role = await prisma.userRole.findUnique({ where: { code: def.code } });
    if (!role) {
      role = await prisma.userRole.create({
        data: {
          id: randomUUID(),
          code: def.code,
          name: def.name,
          description: def.description,
          scope: 'BACKOFFICE',
        },
      });
      console.log(`  + ${def.code}`);
    } else if (role.name === OLD_PLANNER_NAME) {
      // El rol de siempre pasa a llamarse Administrador (si nadie lo renombró).
      await prisma.userRole.update({
        where: { id: role.id },
        data: { name: def.name, description: def.description },
      });
      console.log(`  ~ ${def.code} → ${def.name}`);
    }
    // Solo se crean los permisos que faltan: lo ajustado a mano se respeta.
    for (const { section, level } of roleSectionLevels(def)) {
      const sec = await prisma.apiSection.findUniqueOrThrow({
        where: { code: section },
      });
      await prisma.roleApiSectionPermission.upsert({
        where: {
          userRoleId_apiSectionId: {
            userRoleId: role.id,
            apiSectionId: sec.id,
          },
        },
        create: {
          userRoleId: role.id,
          apiSectionId: sec.id,
          permissionLevel: level,
        },
        update: {},
      });
    }
  }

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

  console.log('→ Asistente de Unaly...');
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
// editado en el backoffice (instrucciones, modelo, herramientas) no se pisa.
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
    PLANNER: 'Asistente del organizador',
    VENUE: 'Asistente de la finca',
    COUPLE: 'Asistente de los novios',
  } as const;
  const jobs = {
    PLANNER:
      'Responde sobre todas las bodas y prepara mensajes y recordatorios.',
    VENUE:
      'Responde sobre los eventos de la finca, sin ver presupuestos ni pagos.',
    COUPLE: 'Les dice qué les queda por hacer y les ayuda a no olvidar nada.',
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
          description: jobs[view],
          instructions: ASSISTANT_INSTRUCTIONS[view],
          modelId: model.id,
          reasoningEffort: 'low',
          maxOutputTokens: 1500,
          tools: tools.join(','),
          audience: view,
          placements: 'assistant',
          ...(tono ? { skills: { create: [{ skillId: tono.id }] } } : {}),
        },
      });
      console.log(`  + ${code}`);
      continue;
    }
    // Las herramientas no se tocan: un administrador ha podido quitarlas.
    if (!existing.audience) {
      await prisma.aiAgent.update({
        where: { id: existing.id },
        data: { audience: view, placements: 'assistant' },
      });
      console.log(`  ~ ${code}: para ${view}`);
    }
    // Los nombres de antes, de cuando no los veía nadie, si siguen puestos.
    if (existing.description === 'Asistente de la herramienta de bodas.')
      await prisma.aiAgent.update({
        where: { id: existing.id },
        data: {
          description: jobs[view],
          ...(existing.name.startsWith('Unaly · ')
            ? { name: names[view] }
            : {}),
        },
      });
  }
  await seedNewAgents(prisma);
}

/** Los especializados se crean una vez; luego manda el panel. */
async function seedNewAgents(prisma: PrismaService) {
  for (const s of WEDDING_SKILLS)
    await prisma.aiSkill.upsert({
      where: { code: s.code },
      create: s,
      update: {},
    });
  for (const {
    model,
    effort,
    skills,
    tools,
    placements,
    maxOutputTokens = 1500,
    enabled = false,
    ...a
  } of WEDDING_AGENTS) {
    if (await prisma.aiAgent.findUnique({ where: { code: a.code } })) continue;
    const row =
      (await prisma.aiModel.findUnique({ where: { modelId: model } })) ??
      (await prisma.aiModel.findFirst({
        where: { enabled: true },
        orderBy: { sortOrder: 'asc' },
      }));
    if (!row) {
      console.log(`  · ${a.code}: sin modelos de IA todavía, se crea luego`);
      continue;
    }
    const found = await prisma.aiSkill.findMany({
      where: { code: { in: skills } },
      select: { id: true },
    });
    await prisma.aiAgent.create({
      data: {
        ...a,
        placements: placements.join(','),
        tools: tools.join(','),
        modelId: row.id,
        reasoningEffort: effort,
        maxOutputTokens,
        enabled,
        skills: { create: found.map((s) => ({ skillId: s.id })) },
      },
    });
    console.log(`  + ${a.code}${enabled ? '' : ' (apagado)'}`);
  }
}
