import type { BodasView } from '../layout/views';
import type { Guide, GuideStep } from './api';

export interface StepText {
  title: string;
  /** Detrás de «Lo siguiente es…». */
  next: string;
  time: string;
  why: string;
  example: [string, string][];
  exampleLabel?: string;
  cta: string;
  skip?: string;
  /** Cuando aún no se puede hacer. */
  wait?: string;
  /** Lo que basta para darlo por hecho, dentro de su pantalla. */
  tip: string;
  to: (guide: Guide) => string;
  /** Pantallas donde se le acompaña. */
  on: RegExp;
  /** Se da por hecho al abrirlo. */
  bySeeing?: boolean;
}

const venueTab = (tab: string) => (g: Guide) =>
  `/fincas/${g.scopeId}?tab=${tab}`;
const VENUE = /^\/fincas\/[^/]+$/;

const PLANNER: Record<string, StepText> = {
  finca: {
    title: 'Añade tu primera finca',
    next: 'añadir tu primera finca',
    time: '5 min',
    why: 'Cada boda se celebra en una finca. Con su nombre, su aforo y su contacto ya puedes reservar fechas.',
    example: [
      ['Finca El Olivar', 'Toledo · hasta 220 personas'],
      ['Contacto', 'eventos@elolivar.example'],
      ['Acceso', 'Le llega un email para entrar'],
    ],
    cta: 'Añadir finca',
    tip: 'Con el nombre basta para seguir. Lo demás lo puede completar la propia finca.',
    to: () => '/fincas?nueva=1',
    on: /^\/fincas/,
  },
  boda: {
    title: 'Da de alta una boda',
    next: 'dar de alta una boda',
    time: '3 min',
    why: 'Con los nombres basta para empezar. La fecha y la finca pueden venir después.',
    example: [
      ['Marta & Hugo', '22 de mayo de 2027'],
      ['Finca El Olivar', 'Fecha reservada'],
      ['Tareas', 'Repartidas entre pareja, finca y tú'],
    ],
    cta: 'Crear boda',
    tip: 'Solo hacen falta los nombres. La fecha y la finca pueden venir después.',
    to: () => '/bodas/nueva',
    on: /^\/bodas\/[^/]+$/,
  },
  legal: {
    title: 'Publica las condiciones y la privacidad',
    next: 'publicar las condiciones y la privacidad',
    time: '5 min',
    why: 'Es lo que aceptan los novios y la finca la primera vez que entran. El texto ya está escrito: pon tus datos y revísalo.',
    example: [
      ['Titular', 'Nombre, NIF y dirección'],
      ['Condiciones de uso', 'Borrador listo'],
      ['Política de privacidad', 'Borrador listo'],
    ],
    cta: 'Revisar y publicar',
    tip: 'Rellena los datos del titular y publica los dos textos: las condiciones y la privacidad.',
    to: () => '/legal',
    on: /^\/legal/,
  },
  novios: {
    title: 'Invita a los novios',
    next: 'invitar a los novios',
    time: '1 min',
    why: 'Reciben un enlace por email y entran sin contraseña. Desde su app llevan los invitados, la web y sus tareas.',
    example: [
      ['Marta & Hugo', 'marta@correo.example'],
      ['Qué ven', 'Su boda, y nada más'],
    ],
    cta: 'Enviar invitación',
    wait: 'Primero da de alta una boda.',
    tip: 'Pulsa «Invitar a su app». Si la boda no tiene email de contacto, añádelo antes en «Editar datos».',
    to: (g) => (g.weddingId ? `/bodas/${g.weddingId}` : '/bodas'),
    on: /^\/bodas(\/[^/]+)?$/,
  },
  equipo: {
    title: 'Suma a tu equipo',
    next: 'sumar a tu equipo',
    time: '2 min',
    why: 'Cada persona entra con su cuenta y administra las bodas contigo. Las fincas y los novios se invitan desde su finca y su boda.',
    example: [
      ['Laura Méndez', 'Administradora'],
      ['Pilar Romero', 'Administradora'],
    ],
    cta: 'Invitar a alguien',
    skip: 'Trabajo por mi cuenta',
    tip: 'Invita a la primera persona. Puedes quitarle el acceso cuando quieras.',
    to: () => '/equipo',
    on: /^\/equipo/,
  },
};

const VENUE_STEPS: Record<string, StepText> = {
  ficha: {
    title: 'Completa la ficha de la finca',
    next: 'completar la ficha de la finca',
    time: '3 min',
    why: 'La dirección, el teléfono y el aforo son lo primero que consultan la organización y los novios.',
    example: [
      ['Dirección', 'Camino del Olivar, 12, Toledo'],
      ['Teléfono de eventos', '925 000 000'],
      ['Aforo máximo', '220 personas'],
    ],
    cta: 'Completar la ficha',
    tip: 'Con la dirección, el teléfono y el aforo queda hecho.',
    to: (g) => `/fincas/${g.scopeId}?editar=1`,
    on: VENUE,
  },
  espacios: {
    title: 'Añade tus espacios',
    next: 'añadir tus espacios',
    time: '5 min',
    why: 'El jardín, el salón, la carpa: con ellos se montan el plano de mesas y el cronograma de cada boda.',
    example: [
      ['Jardín de los olivos', 'Exterior · 200 personas'],
      ['Salón principal', 'Interior · 220 personas'],
      ['Terraza', 'Exterior · 90 personas'],
    ],
    cta: 'Añadir un espacio',
    tip: 'Con un espacio basta para seguir. Podrás añadir el resto cuando quieras.',
    to: (g) => `/fincas/${g.scopeId}?tab=espacios&nuevo=1`,
    on: VENUE,
  },
  fechas: {
    title: 'Marca las fechas que ya tienes ocupadas',
    next: 'marcar las fechas que ya tienes ocupadas',
    time: '3 min',
    why: 'Así nadie te pide una visita ni te propone una boda en un día que no está libre.',
    example: [
      ['Sábado 5 de junio', 'Bloqueado'],
      ['Sábado 19 de junio', 'Pre-reserva hasta el 15 de enero'],
      ['Los demás días', 'Libres'],
    ],
    cta: 'Abrir el calendario',
    skip: 'No tengo ninguna',
    tip: 'Toca un día del calendario para bloquearlo. Las bodas de Unaly ya se marcan solas.',
    to: venueTab('disponibilidad&ver=calendario'),
    on: VENUE,
  },
  carta: {
    title: 'Sube tu carta',
    next: 'subir tu carta',
    time: '10 min',
    why: 'Los novios asignan un menú a cada invitado, y los alérgenos ya van marcados para cocina.',
    example: [
      ['Menú de primavera', '4 platos · 95 €'],
      ['Menú infantil', '3 platos · 38 €'],
      ['Alérgenos', 'En cada plato'],
    ],
    cta: 'Crear un menú',
    skip: 'La lleva el catering',
    tip: 'Añade los platos con sus alérgenos y júntalos en tu primer menú.',
    to: venueTab('carta'),
    on: VENUE,
  },
  equipo: {
    title: 'Da acceso a tu equipo',
    next: 'dar acceso a tu equipo',
    time: '2 min',
    why: 'Tu equipo consulta bodas y horarios desde su móvil. Solo quien tú digas puede cambiar la ficha.',
    example: [
      ['Rosa Gil', 'Responsable'],
      ['Iván Soto', 'Equipo de sala'],
    ],
    cta: 'Invitar a alguien',
    skip: 'Estoy solo yo',
    tip: 'Le llega un email para entrar, sin contraseña.',
    to: venueTab('equipo'),
    on: VENUE,
  },
};

const CATERER: Record<string, StepText> = {
  boda: {
    title: 'Conoce tu primera boda',
    next: 'conocer tu primera boda',
    time: '2 min',
    why: 'Tienes los comensales y los horarios desde el primer día. El menú, las alergias y las mesas salen cuando los novios los entregan.',
    exampleLabel: 'Lo que ya puedes ver',
    example: [
      ['Comensales', 'Cuántos han confirmado'],
      ['Horarios', 'El día, hora a hora'],
      ['Entregas', 'Menú, alergias y mesas, cuando lleguen'],
    ],
    cta: 'Abrir la boda',
    wait: 'Te avisaremos cuando la organización te asigne una.',
    tip: 'Aquí tienes los comensales y los horarios. Lo que falta saldrá cuando lo entreguen los novios.',
    to: (g) => (g.weddingId ? `/catering/bodas/${g.weddingId}` : '/catering'),
    on: /^\/catering\/bodas\//,
    bySeeing: true,
  },
  pruebas: {
    title: 'Pon tu horario de pruebas de menú',
    next: 'poner tu horario de pruebas de menú',
    time: '3 min',
    why: 'Los novios solo pueden pedirte cita en estas horas, y tú confirmas cada una.',
    example: [
      ['Martes y jueves', 'De 17:00 a 20:00'],
      ['Duración', '1 hora por prueba'],
    ],
    cta: 'Poner horario',
    skip: 'No hago pruebas',
    tip: 'Elige los días y las horas en que atiendes, y guarda.',
    to: () => '/citas',
    on: /^\/citas/,
  },
  avisos: {
    title: 'Elige cómo te avisamos',
    next: 'elegir cómo te avisamos',
    time: '1 min',
    why: 'Si una alergia cambia después de entregada, lo sabrás. Decide si quieres también un email.',
    example: [
      ['Cambios de alergias', 'En Unaly y por email'],
      ['Entregas nuevas', 'En Unaly y por email'],
      ['Mensajes', 'Solo en Unaly'],
    ],
    cta: 'Revisar mis avisos',
    tip: 'Cambia lo que quieras. Si te va bien como está, no hace falta tocar nada.',
    to: () => '/avisos',
    on: /^\/avisos/,
    bySeeing: true,
  },
  alergias: {
    title: 'Revisa las alergias y baja el Excel',
    next: 'revisar las alergias',
    time: 'Más adelante',
    why: 'Cuando los novios entreguen las alergias, las marcas como vistas y te llevas la hoja de cocina, ordenada por mesas.',
    example: [
      ['Alergias', 'Mesa, nombre y gravedad'],
      ['Excel de cocina', 'Una fila por invitado'],
    ],
    cta: '',
    wait: 'Te avisaremos cuando las entreguen.',
    tip: '',
    to: () => '/catering',
    on: /^$/,
  },
};

export const STEPS: Record<BodasView, Record<string, StepText>> = {
  PLANNER,
  VENUE: VENUE_STEPS,
  CATERER,
};

export const END: Record<BodasView, { title: string; text: string }> = {
  PLANNER: {
    title: 'Todo listo para trabajar',
    text: 'Tu primera boda está en marcha. A partir de ahora esta pantalla te enseña tus bodas.',
  },
  VENUE: {
    title: 'Tu finca está lista',
    text: 'La organización y los novios ya ven tu ficha y tus espacios. Aquí tendrás tus próximas bodas.',
  },
  CATERER: {
    title: 'Ya lo tienes todo',
    text: 'Te avisaremos cuando los novios entreguen las alergias. Aquí tendrás tus próximos servicios.',
  },
};

/** El primero que se puede hacer; si no hay, el que está esperando. */
export const nextStep = (steps: GuideStep[]): GuideStep | undefined =>
  steps.find((s) => s.status === 'TODO') ??
  steps.find((s) => s.status === 'WAITING');

export const progressText = (g: Pick<Guide, 'done' | 'total'>) =>
  `${g.done} de ${g.total} ${g.done === 1 ? 'hecho' : 'hechos'}`;
