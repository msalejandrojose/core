import type { SpecialPermission } from '../../../iam/domain/services/special-permissions';
import type { PlannerArea } from './wedding-actor';

// Permisos especiales de la organización: no es lo mismo entrar en Invitados
// que ver sus alergias. Cada uno cuelga de un área y necesita un nivel en
// ella; si nadie lo quita, va con el área. Nunca afectan a los novios, a la
// finca ni al catering, que tienen sus propias reglas.

export const WEDDING_SPECIAL_KEYS = [
  'signatures',
  'history',
  'contacts',
  'diets',
  'invitations',
  'deleteGuests',
  'payments',
  'issueInvoices',
  'deletePayments',
  'commission',
] as const;
export type WeddingSpecial = (typeof WEDDING_SPECIAL_KEYS)[number];

export const SPECIAL_RULES: Record<
  WeddingSpecial,
  { code: string; name: string; area: PlannerArea; level: 'READ' | 'WRITE' }
> = {
  signatures: {
    code: 'weddings.signatures',
    name: 'Pedir firmas de documentos',
    area: 'weddings',
    level: 'WRITE',
  },
  history: {
    code: 'weddings.history',
    name: 'Ver el historial de cambios',
    area: 'weddings',
    level: 'READ',
  },
  contacts: {
    code: 'weddings.guests.contacts',
    name: 'Ver teléfonos y correos',
    area: 'guests',
    level: 'READ',
  },
  diets: {
    code: 'weddings.guests.diets',
    name: 'Ver alergias y dietas',
    area: 'guests',
    level: 'READ',
  },
  invitations: {
    code: 'weddings.guests.invitations',
    name: 'Enviar invitaciones',
    area: 'guests',
    level: 'WRITE',
  },
  deleteGuests: {
    code: 'weddings.guests.delete',
    name: 'Borrar invitados',
    area: 'guests',
    level: 'WRITE',
  },
  payments: {
    code: 'weddings.finance.payments',
    name: 'Ver los pagos de la pareja',
    area: 'finance',
    level: 'READ',
  },
  issueInvoices: {
    code: 'weddings.finance.issue_invoices',
    name: 'Emitir y anular facturas',
    area: 'finance',
    level: 'WRITE',
  },
  deletePayments: {
    code: 'weddings.finance.delete_payments',
    name: 'Borrar pagos',
    area: 'finance',
    level: 'WRITE',
  },
  commission: {
    code: 'weddings.venues.commission',
    name: 'Ver la comisión de Unaly',
    area: 'venues',
    level: 'READ',
  },
};

/** Para el seed: una sección hija por cada uno. */
export const WEDDING_SPECIALS: SpecialPermission[] = WEDDING_SPECIAL_KEYS.map(
  (key) => {
    const { code, name, area, level } = SPECIAL_RULES[key];
    return {
      code,
      name,
      section: area === 'weddings' ? 'weddings' : `weddings.${area}`,
      level,
    };
  },
);
