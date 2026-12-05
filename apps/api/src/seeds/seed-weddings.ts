import { randomUUID } from 'node:crypto';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { PrismaService } from '../infrastructure/database/prisma/prisma.service';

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

  console.log('✓ Seed de bodas completado.');
  await app.close();
}

bootstrap().catch((err) => {
  console.error(err);
  process.exit(1);
});
