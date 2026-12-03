import type { MealType } from '../entities/meal-entry.entity';
import type { FoodSection } from './typical-foods';

/**
 * Temporadas de la comida en España: las fiestas (Navidad, Carnaval, San
 * Valentín, Semana Santa, San Juan, Halloween y Todos los Santos) y, entre
 * ellas, las estaciones, para que siempre haya algo «de temporada». Con la
 * temporada del día, «Añadir comida» abre con sus platos típicos y la app pinta
 * su animación (`code` es también la clave del tema visual). Dominio puro.
 *
 * Los nombres de los platos son los del catálogo global
 * (`seeds/brio-foods.data.ts` y `seed-brio.ts`).
 */

export type SeasonCode =
  | 'navidad'
  | 'san-valentin'
  | 'carnaval'
  | 'semana-santa'
  | 'san-juan'
  | 'halloween'
  | 'verano'
  | 'otono'
  | 'invierno'
  | 'primavera';

/**
 * Cuándo es. `fixed`: del día `MM-DD` al `MM-DD` (puede cruzar de año, como
 * Navidad). `easter`: días antes (negativo) o después del Domingo de
 * Resurrección, para las fiestas que se mueven con la Pascua.
 */
export type SeasonWindow =
  | { kind: 'fixed'; from: string; to: string }
  | { kind: 'easter'; from: number; to: number };

export interface Season {
  code: SeasonCode;
  /** Nombre corto: título de la sección en «Añadir comida». */
  label: string;
  /** Frase del aviso en la pestaña Comida. */
  title: string;
  /** Qué es típico, en una línea. */
  blurb: string;
  /** Dibujo de la sección (ui/food-icons.data.ts de la app). */
  icon: string;
  /** Fiesta (aviso destacado) o estación (de relleno, más discreta). */
  kind: 'festivity' | 'season';
  window: SeasonWindow;
  /** Platos que se sugieren en cada momento del día. */
  meals: Record<MealType, readonly string[]>;
}

export interface ActiveSeason extends Season {
  /** Días concretos (`YYYY-MM-DD`) en que empieza y acaba esta vez. */
  startsOn: string;
  endsOn: string;
}

// ── Listas que se repiten entre momentos del día ────────────────────────────

const NAVIDAD_DULCES = [
  'Turrón de Jijona',
  'Turrón de Alicante',
  'Turrón de chocolate crujiente',
  'Polvorón',
  'Mantecado',
  'Mazapán',
  'Peladillas',
  'Roscón de Reyes (sin relleno)',
  'Roscón de Reyes relleno de crema pastelera',
  'Roscón de Reyes relleno de nata',
];
const NAVIDAD_PLATOS = [
  'Cordero asado',
  'Cochinillo asado',
  'Pavo relleno',
  'Langostinos cocidos',
  'Gambas a la plancha',
  'Sopa de marisco',
  'Consomé',
  'Canelones de carne',
  'Besugo al horno',
  "Escudella i carn d'olla",
  'Lombarda con manzana',
  'Cardo con almendras',
  'Jamón ibérico de bellota',
  'Croquetas de jamón',
];
const VALENTIN_DULCES = [
  'Fresas con chocolate',
  'Bombones de chocolate',
  'Tarta de chocolate',
  'Coulant de chocolate',
  'Tarta de queso (cheesecake)',
];
const CARNAVAL_DULCES = [
  'Orejas de carnaval',
  'Filloas',
  'Flores de carnaval',
  'Bartolillos',
  'Coca de llardons',
];
const SEMANA_SANTA_DULCES = [
  'Torrijas',
  'Torrijas de vino',
  'Pestiños',
  'Buñuelos de viento',
  'Leche frita',
  'Mona de Pascua',
  'Rosquillas de anís',
  'Huevo de Pascua de chocolate',
  'Arroz con leche',
];
const SEMANA_SANTA_PLATOS = [
  'Potaje de vigilia',
  'Bacalao al pil pil',
  'Soldaditos de Pavía',
  'Tortillitas de bacalao',
  'Bacalao con tomate',
  'Garbanzos con espinacas',
  'Hornazo',
];
const VERANO_FRUTA = [
  'Sandía',
  'Melón',
  'Melocotón',
  'Nectarina',
  'Paraguayo',
  'Cerezas',
];
const VERANO_FRESCO = [
  'Granizado de limón',
  'Polo de hielo',
  'Helado de vainilla',
  'Horchata de chufa',
];
const VERANO_PLATOS = [
  'Gazpacho',
  'Salmorejo',
  'Ajoblanco',
  'Pipirrana',
  'Esqueixada',
  'Ensaladilla rusa',
  'Ensalada caprese',
  'Paella mixta',
  'Espetos de sardinas',
  'Sardinas a la plancha',
  'Boquerones en vinagre',
];
const SANTOS_DULCES = [
  'Huesos de santo',
  'Panellets',
  'Buñuelos de viento',
  'Castañas asadas',
];
const SANTOS_PLATOS = [
  'Crema de calabaza',
  'Calabaza asada',
  'Boniato asado',
  'Revuelto de setas',
  'Risotto de setas',
];
const OTONO_FRUTA = [
  'Caqui',
  'Granada',
  'Uvas',
  'Higos',
  'Manzana asada',
  'Castañas asadas',
];
const OTONO_PLATOS = [
  'Crema de calabaza',
  'Setas a la plancha',
  'Revuelto de setas',
  'Risotto de setas',
  'Boniato asado',
  'Calabaza asada',
  'Lentejas estofadas con chorizo',
];
const INVIERNO_PLATOS = [
  'Cocido madrileño',
  'Fabada asturiana',
  'Lentejas estofadas con chorizo',
  'Caldo gallego',
  'Sopa castellana',
  'Lacón con grelos',
  'Calçots con salsa romesco',
  'Garbanzos con espinacas',
  'Crema de verduras',
];
const INVIERNO_FRUTA = ['Naranja', 'Mandarina', 'Kiwi', 'Chocolate a la taza'];
const PRIMAVERA_FRUTA = [
  'Fresas',
  'Fresas con nata',
  'Nísperos',
  'Cerezas',
  'Albaricoques',
];
const PRIMAVERA_PLATOS = [
  'Espárragos verdes a la plancha',
  'Espárragos blancos',
  'Alcachofas a la plancha',
  'Habas con jamón',
  'Guisantes con jamón',
  'Menestra de verduras',
  'Ensalada mixta',
  'Salmorejo',
];

/**
 * En orden de preferencia: la primera que cae en el día gana. Las fiestas van
 * antes que las estaciones, que cubren el resto del año sin huecos.
 */
export const SEASONS: readonly Season[] = [
  {
    code: 'navidad',
    label: 'Navidad',
    title: 'Ya es Navidad',
    blurb: 'Turrón, polvorones, roscón, cordero y marisco',
    icon: 'turron',
    kind: 'festivity',
    window: { kind: 'fixed', from: '12-01', to: '01-06' },
    meals: {
      BREAKFAST: [
        'Roscón de Reyes (sin relleno)',
        'Roscón de Reyes relleno de nata',
        'Roscón de Reyes relleno de crema pastelera',
        'Chocolate a la taza',
        'Churros',
        'Polvorón',
        'Mantecado',
      ],
      SNACK: [
        ...NAVIDAD_DULCES,
        'Chocolate a la taza',
        'Jamón ibérico de bellota',
        'Langostinos cocidos',
        'Uvas de la suerte',
      ],
      LUNCH: [
        ...NAVIDAD_PLATOS,
        'Turrón de Jijona',
        'Turrón de Alicante',
        'Cava',
      ],
      DINNER: [
        ...NAVIDAD_PLATOS,
        ...NAVIDAD_DULCES,
        'Uvas de la suerte',
        'Cava',
        'Sidra',
      ],
    },
  },
  {
    code: 'san-valentin',
    label: 'San Valentín',
    title: 'Feliz San Valentín',
    blurb: 'Fresas con chocolate, bombones y algo para compartir',
    icon: 'heart',
    kind: 'festivity',
    window: { kind: 'fixed', from: '02-13', to: '02-14' },
    meals: {
      BREAKFAST: [
        'Fresas con chocolate',
        'Tortitas (pancakes)',
        'Chocolate a la taza',
        'Fresas',
      ],
      SNACK: VALENTIN_DULCES,
      LUNCH: [
        'Risotto de setas',
        'Salmón al horno',
        'Entrecot a la plancha',
        'Sushi variado (maki y nigiri)',
        ...VALENTIN_DULCES,
      ],
      DINNER: [
        'Risotto de setas',
        'Salmón al horno',
        'Entrecot a la plancha',
        'Sushi variado (maki y nigiri)',
        ...VALENTIN_DULCES,
        'Cava',
      ],
    },
  },
  {
    // Del Jueves Lardero al Miércoles de Ceniza (entierro de la sardina).
    code: 'carnaval',
    label: 'Carnaval',
    title: '¡Es Carnaval!',
    blurb: 'Orejas, filloas, flores y lacón con grelos',
    icon: 'mask',
    kind: 'festivity',
    window: { kind: 'easter', from: -52, to: -46 },
    meals: {
      BREAKFAST: [...CARNAVAL_DULCES, 'Chocolate a la taza'],
      SNACK: [...CARNAVAL_DULCES, 'Chicharrones'],
      LUNCH: [
        'Lacón con grelos',
        'Botillo con cachelos',
        'Cocido madrileño',
        'Sardinas a la plancha',
        ...CARNAVAL_DULCES,
      ],
      DINNER: [
        'Lacón con grelos',
        'Botillo con cachelos',
        'Sardinas a la plancha',
        'Chicharrones',
        ...CARNAVAL_DULCES,
      ],
    },
  },
  {
    // Del Viernes de Dolores al Lunes de Pascua (el de la mona).
    code: 'semana-santa',
    label: 'Semana Santa',
    title: 'Llega la Semana Santa',
    blurb: 'Torrijas, pestiños, potaje y bacalao',
    icon: 'torrija',
    kind: 'festivity',
    window: { kind: 'easter', from: -9, to: 1 },
    meals: {
      BREAKFAST: [
        'Torrijas',
        'Torrijas de vino',
        'Mona de Pascua',
        'Rosquillas de anís',
        'Pestiños',
        'Chocolate a la taza',
      ],
      SNACK: [...SEMANA_SANTA_DULCES, 'Hornazo', 'Soldaditos de Pavía'],
      LUNCH: [
        ...SEMANA_SANTA_PLATOS,
        'Torrijas',
        'Leche frita',
        'Arroz con leche',
      ],
      DINNER: [...SEMANA_SANTA_PLATOS, 'Torrijas', 'Buñuelos de viento'],
    },
  },
  {
    code: 'san-juan',
    label: 'San Juan',
    title: 'Noche de San Juan',
    blurb: 'Coca de San Juan, sardinas y cava junto a la hoguera',
    icon: 'salmon',
    kind: 'festivity',
    window: { kind: 'fixed', from: '06-21', to: '06-24' },
    meals: {
      BREAKFAST: [
        'Coca de San Juan',
        'Horchata de chufa',
        'Granizado de limón',
        ...VERANO_FRUTA,
      ],
      SNACK: [
        'Coca de San Juan',
        'Horchata de chufa',
        ...VERANO_FRESCO,
        'Sandía',
      ],
      LUNCH: [
        'Espetos de sardinas',
        'Sardinas a la plancha',
        'Pipirrana',
        'Ensaladilla rusa',
        'Gazpacho',
        'Coca de San Juan',
        'Sangría',
      ],
      DINNER: [
        'Espetos de sardinas',
        'Sardinas a la plancha',
        'Pipirrana',
        'Ensaladilla rusa',
        'Coca de San Juan',
        'Cava',
        'Sangría',
      ],
    },
  },
  {
    code: 'halloween',
    label: 'Halloween',
    title: 'Halloween y Todos los Santos',
    blurb: 'Huesos de santo, panellets, castañas y calabaza',
    icon: 'pumpkin',
    kind: 'festivity',
    window: { kind: 'fixed', from: '10-25', to: '11-02' },
    meals: {
      BREAKFAST: [
        'Buñuelos de viento',
        'Huesos de santo',
        'Panellets',
        'Chocolate a la taza',
        'Caqui',
        'Granada',
      ],
      SNACK: [
        ...SANTOS_DULCES,
        'Boniato asado',
        'Manzana asada',
        'Membrillo con queso',
      ],
      LUNCH: [
        ...SANTOS_PLATOS,
        'Lentejas estofadas con chorizo',
        'Buñuelos de viento',
        'Huesos de santo',
      ],
      DINNER: [...SANTOS_PLATOS, ...SANTOS_DULCES],
    },
  },
  {
    code: 'verano',
    label: 'Verano',
    title: 'Comida de verano',
    blurb: 'Gazpacho, salmorejo, espetos y mucha fruta fresca',
    icon: 'icecream',
    kind: 'season',
    window: { kind: 'fixed', from: '06-15', to: '09-15' },
    meals: {
      BREAKFAST: [
        ...VERANO_FRUTA,
        'Horchata de chufa',
        'Granizado de limón',
        'Tostada con tomate y aceite',
      ],
      SNACK: [
        ...VERANO_FRESCO,
        ...VERANO_FRUTA,
        'Tinto de verano',
        'Clara (cerveza con limón)',
      ],
      LUNCH: [...VERANO_PLATOS, 'Sandía', 'Melón', 'Tinto de verano'],
      DINNER: [
        ...VERANO_PLATOS,
        'Sandía',
        'Melón',
        'Polo de hielo',
        'Tinto de verano',
      ],
    },
  },
  {
    code: 'otono',
    label: 'Otoño',
    title: 'Sabores de otoño',
    blurb: 'Setas, calabaza, castañas, caqui y granada',
    icon: 'chestnut',
    kind: 'season',
    window: { kind: 'fixed', from: '09-16', to: '11-30' },
    meals: {
      BREAKFAST: [
        ...OTONO_FRUTA,
        'Chocolate a la taza',
        'Gachas de avena con leche',
      ],
      SNACK: [...OTONO_FRUTA, 'Membrillo con queso', 'Boniato asado'],
      LUNCH: [...OTONO_PLATOS, 'Caqui', 'Granada'],
      DINNER: [...OTONO_PLATOS, 'Manzana asada', 'Caqui'],
    },
  },
  {
    code: 'invierno',
    label: 'Invierno',
    title: 'Platos de cuchara',
    blurb: 'Cocido, fabada, caldo gallego, calçots y cítricos',
    icon: 'stew',
    kind: 'season',
    window: { kind: 'fixed', from: '01-07', to: '03-19' },
    meals: {
      BREAKFAST: [
        ...INVIERNO_FRUTA,
        'Churros',
        'Porras',
        'Gachas de avena con leche',
      ],
      SNACK: [...INVIERNO_FRUTA, 'Castañas asadas', 'Churros'],
      LUNCH: [...INVIERNO_PLATOS, 'Naranja', 'Mandarina'],
      DINNER: [
        'Sopa castellana',
        'Caldo gallego',
        'Crema de verduras',
        'Calçots con salsa romesco',
        'Lacón con grelos',
        'Naranja',
        'Kiwi',
      ],
    },
  },
  {
    code: 'primavera',
    label: 'Primavera',
    title: 'Llega la primavera',
    blurb: 'Fresas, nísperos, espárragos, habas y alcachofas',
    icon: 'berries',
    kind: 'season',
    window: { kind: 'fixed', from: '03-20', to: '06-14' },
    meals: {
      BREAKFAST: [
        ...PRIMAVERA_FRUTA,
        'Yogur natural',
        'Tostada con tomate y aceite',
      ],
      SNACK: [...PRIMAVERA_FRUTA, 'Yogur natural'],
      LUNCH: [...PRIMAVERA_PLATOS, 'Fresas', 'Fresas con nata'],
      DINNER: [...PRIMAVERA_PLATOS, 'Fresas', 'Nísperos'],
    },
  },
];

/** Domingo de Resurrección (`YYYY-MM-DD`) — algoritmo gregoriano anónimo (Meeus). */
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function addDays(day: string, delta: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

/** Los días concretos de una temporada que empieza en `year` (o termina, si cruza de año). */
function rangesFor(window: SeasonWindow, year: number): [string, string][] {
  if (window.kind === 'easter') {
    const easter = easterSunday(year);
    return [[addDays(easter, window.from), addDays(easter, window.to)]];
  }
  const { from, to } = window;
  // Cruza de año (Navidad): la del año pasado que acaba en este y la que empieza en este.
  if (from > to)
    return [
      [`${year - 1}-${from}`, `${year}-${to}`],
      [`${year}-${from}`, `${year + 1}-${to}`],
    ];
  return [[`${year}-${from}`, `${year}-${to}`]];
}

/** La temporada de un día (`YYYY-MM-DD`). Siempre hay una: las estaciones cubren el año. */
export function seasonFor(day: string): ActiveSeason | null {
  const year = Number(day.slice(0, 4));
  for (const season of SEASONS) {
    for (const [startsOn, endsOn] of rangesFor(season.window, year)) {
      if (day >= startsOn && day <= endsOn)
        return { ...season, startsOn, endsOn };
    }
  }
  return null;
}

/** La sección «de temporada» de un momento del día, para «Añadir comida». */
export function seasonSection(season: Season, mealType: MealType): FoodSection {
  return {
    code: `temporada-${season.code}`,
    label: season.label,
    icon: season.icon,
    group: 'season',
    foods: [...new Set(season.meals[mealType])],
  };
}
