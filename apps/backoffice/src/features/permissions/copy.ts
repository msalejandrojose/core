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
  blog: { name: 'Blog', help: 'Artículos de la web.' },
  'blog.posts': { name: 'Artículos' },
  'blog.categories': { name: 'Categorías' },
  'blog.tags': { name: 'Etiquetas' },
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
  leads: { name: 'Contactos', help: 'Quien ha pedido información.' },
  notifications: {
    name: 'Notificaciones',
    help: 'Correos, WhatsApp y avisos que se envían.',
  },
  workflows: { name: 'Automatizaciones' },
  geo: { name: 'Localización', help: 'Países, provincias y municipios.' },
  'geo.countries': { name: 'Países' },
  'geo.regions': { name: 'Comunidades autónomas' },
  'geo.provinces': { name: 'Provincias' },
  'geo.municipalities': { name: 'Municipios' },
  'geo.postal_codes': { name: 'Códigos postales' },
  ota: { name: 'Versiones de la app' },
  'ota.builds': { name: 'Compilaciones' },
  'ota.bundles': { name: 'Actualizaciones' },
  racing: { name: 'Racing' },
};

/** Orden de los grupos; los que falten, detrás y por nombre. */
export const GROUP_ORDER = [
  'root',
  'weddings',
  'iam',
  'blog',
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
  ota: 2,
  racing: 2,
  'racing.track_popularity': 1,
  workflows: 2,
};

export function maxFor(code: string): Rank {
  for (let c = code; c; c = c.slice(0, Math.max(0, c.lastIndexOf('.'))))
    if (MAX[c]) return MAX[c];
  return 3;
}
