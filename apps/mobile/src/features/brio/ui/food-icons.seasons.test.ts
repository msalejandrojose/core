import { describe, expect, it } from 'vitest';
import { iconForFood } from './food-icons.data';

/** Platos de temporada del catálogo (Navidad, Carnaval, Semana Santa…): ninguno con el plato genérico. */
const SEASON_FOODS = [
  "Turrón de Jijona",
  "Turrón de Alicante",
  "Turrón de chocolate crujiente",
  "Polvorón",
  "Mantecado",
  "Mazapán",
  "Peladillas",
  "Roscón de Reyes (sin relleno)",
  "Roscón de Reyes relleno de crema pastelera",
  "Roscón de Reyes relleno de nata",
  "Uvas de la suerte",
  "Cochinillo asado",
  "Pavo relleno",
  "Langostinos cocidos",
  "Sopa de marisco",
  "Consomé",
  "Canelones de carne",
  "Besugo al horno",
  "Lombarda con manzana",
  "Escudella i carn d'olla",
  "Jamón ibérico de bellota",
  "Cardo con almendras",
  "Fresas con chocolate",
  "Bombones de chocolate",
  "Tarta de chocolate",
  "Coulant de chocolate",
  "Orejas de carnaval",
  "Filloas",
  "Flores de carnaval",
  "Bartolillos",
  "Coca de llardons",
  "Botillo con cachelos",
  "Lacón con grelos",
  "Chicharrones",
  "Torrijas",
  "Torrijas de vino",
  "Pestiños",
  "Buñuelos de viento",
  "Leche frita",
  "Mona de Pascua",
  "Hornazo",
  "Huevo de Pascua de chocolate",
  "Rosquillas de anís",
  "Potaje de vigilia",
  "Soldaditos de Pavía",
  "Bacalao al pil pil",
  "Tortillitas de bacalao",
  "Coca de San Juan",
  "Espetos de sardinas",
  "Ajoblanco",
  "Pipirrana",
  "Esqueixada",
  "Ensaladilla rusa",
  "Boquerones en vinagre",
  "Granizado de limón",
  "Polo de hielo",
  "Huesos de santo",
  "Panellets",
  "Castañas asadas",
  "Boniato asado",
  "Crema de calabaza",
  "Calabaza asada",
  "Setas a la plancha",
  "Manzana asada",
  "Membrillo con queso",
  "Sopa castellana",
  "Caldo gallego",
  "Calçots con salsa romesco",
  "Fresas con nata",
  "Nísperos",
  "Espárragos blancos",
  "Habas con jamón",
  "Guisantes con jamón",
  "Alcachofas a la plancha",
  "Menestra de verduras",
];

describe('dibujos de los platos de temporada', () => {
  it.each(SEASON_FOODS)('%s tiene su dibujo', (name) => {
    expect(iconForFood(name)).not.toBe('plate');
  });

  it('cada uno con el dibujo que le toca', () => {
    expect(iconForFood('Turrón de Jijona')).toBe('turron');
    expect(iconForFood('Polvorón')).toBe('turron');
    expect(iconForFood('Torrijas')).toBe('torrija');
    expect(iconForFood('Roscón de Reyes relleno de nata')).toBe('croissant');
    expect(iconForFood('Castañas asadas')).toBe('chestnut');
    expect(iconForFood('Calabaza asada')).toBe('pumpkin');
    expect(iconForFood('Polo de hielo')).toBe('icecream');
    expect(iconForFood('Helado de vainilla')).toBe('icecream');
    expect(iconForFood('Sopa de marisco')).toBe('soup');
    expect(iconForFood('Bombones de chocolate')).toBe('heart');
    expect(iconForFood('Uvas de la suerte')).toBe('grapes');
    expect(iconForFood('Chocolate a la taza')).toBe('coffee');
  });
});
