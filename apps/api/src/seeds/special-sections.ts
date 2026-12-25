import { randomUUID } from 'node:crypto';
import type { PrismaService } from '../infrastructure/database/prisma/prisma.service';
import type { SpecialPermission } from '../modules/iam/domain/services/special-permissions';

/**
 * Permisos especiales, colgando de su sección. Nacen sin nada puesto en
 * ningún rol, así que cada cual sigue pudiendo lo mismo que antes.
 */
export async function seedSpecials(
  prisma: PrismaService,
  specials: readonly SpecialPermission[],
): Promise<void> {
  for (const s of specials) {
    if (await prisma.apiSection.findUnique({ where: { code: s.code } }))
      continue;
    const parent = await prisma.apiSection.findUniqueOrThrow({
      where: { code: s.section },
    });
    await prisma.apiSection.create({
      data: {
        id: randomUUID(),
        code: s.code,
        name: s.name,
        parentSectionId: parent.id,
        requiredLevel: s.level,
      },
    });
    console.log(`  + ${s.code}`);
  }
}
