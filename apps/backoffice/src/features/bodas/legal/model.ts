import type { WeddingContext } from '../api';

/** Lo legal es cosa del administrador, como en la API. */
export const canManageLegal = (ctx: WeddingContext) =>
  ctx.permissions.areas.team === 'WRITE' && ctx.permissions.allWeddings;
