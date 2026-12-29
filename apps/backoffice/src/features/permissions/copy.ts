import type { Rank } from './model';

// Los nombres del catálogo vienen de la API («ai · agents», «IAM · Users»): en
// estas pantallas se dicen en cristiano. Lo que no esté aquí sale con su nombre
// del catálogo.
export const SECTION_COPY: Record<string, { name: string; help?: string }> = {
  root: {
    name: 'Toda la plataforma',
    help: 'De aquí parten todas las secciones.',
  },
  weddings: {
    name: 'Bodas',
    help: 'Bodas, tareas, cronograma y documentos.',
  },
  'weddings.guests': { name: 'Invitados y mesas' },
  'weddings.finance': { name: 'Presupuestos, pagos y facturas' },
  'weddings.venues': { name: 'Fincas' },
  'weddings.messages': { name: 'Mensajes' },
  'weddings.team': { name: 'Equipo' },
  'weddings.all': { name: 'Todas las bodas, no solo las suyas' },
  iam: { name: 'Usuarios y accesos', help: 'Cuentas, roles y permisos.' },
  'iam.users': { name: 'Usuarios' },
  'iam.roles': { name: 'Roles' },
  'iam.permissions': { name: 'Permisos' },
  'iam.api_sections': { name: 'Catálogo de secciones' },
  ai: { name: 'Agentes de IA', help: 'Asistentes, modelos y consumo.' },
  'ai.agents': { name: 'Agentes' },
  'ai.skills': { name: 'Habilidades' },
  'ai.models': { name: 'Modelos' },
  'ai.usage': { name: 'Consumo' },
  forms: {
    name: 'Formularios',
    help: 'Formularios de la web y sus respuestas.',
  },
  files: { name: 'Archivos', help: 'Los ficheros que ha subido cualquiera.' },
  leads: { name: 'Interesados', help: 'Quien ha pedido información.' },
  notifications: {
    name: 'Notificaciones',
    help: 'Correos, WhatsApp y avisos que se envían.',
  },
  workflows: { name: 'Workflows' },
};

/**
 * Partes de la plataforma que Unaly no usa: no se enseñan. Lo que un rol ya
 * tuviera puesto en ellas no cambia, porque solo se guarda lo que se toca.
 */
const UNUSED = new Set(['dashboard', 'blog', 'geo', 'ota', 'racing']);
export const isUnused = (code: string) => UNUSED.has(code.split('.')[0]);

/** Orden de los grupos; los que falten, detrás y por nombre. */
export const GROUP_ORDER = [
  'root',
  'weddings',
  'iam',
  'ai',
  'forms',
  'files',
  'leads',
  'notifications',
];

/**
 * Hasta dónde llega cada parte, según lo que piden sus rutas en la API. Manda
 * la clave más larga; sin ninguna, se puede borrar.
 */
const MAX: Record<string, Rank> = {
  weddings: 2,
  'weddings.all': 1,
  ai: 2,
  'ai.usage': 1,
  leads: 2,
  workflows: 2,
};

export function maxFor(code: string): Rank {
  for (let c = code; c; c = c.slice(0, Math.max(0, c.lastIndexOf('.'))))
    if (MAX[c]) return MAX[c];
  return 3;
}
