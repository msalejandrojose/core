import { describe, expect, it } from 'vitest';
import { iconForFood } from './food-icons.data';

/** Pasta, salsas y especias del catálogo: ninguno con el plato genérico. */
const PANTRY_FOODS = [
  "Pasta cocida",
  "Pasta integral cocida",
  "Pasta seca (en crudo)",
  "Macarrones con chorizo",
  "Macarrones a la boloñesa",
  "Macarrones a la carbonara",
  "Macarrones gratinados con queso",
  "Macarrones con atún y tomate",
  "Espaguetis con tomate",
  "Espaguetis con ajo y aceite (aglio e olio)",
  "Espaguetis con gambas",
  "Espaguetis a la marinera",
  "Espaguetis con almejas",
  "Espaguetis a la puttanesca",
  "Tallarines con nata y champiñones",
  "Fettuccine Alfredo",
  "Pasta con verduras",
  "Pasta con salmón y nata",
  "Pasta con pollo y champiñones",
  "Pasta a los cuatro quesos",
  "Penne all'arrabbiata",
  "Raviolis con tomate",
  "Raviolis de carne con tomate",
  "Raviolis con setas y nata",
  "Raviolis con pesto",
  "Raviolis a los cuatro quesos",
  "Tortellini con nata y jamón",
  "Tortellini con tomate",
  "Ñoquis con salsa de queso",
  "Ñoquis al pesto",
  "Lasaña de verduras",
  "Canelones de espinacas",
  "Tomate frito",
  "Salsa de tomate casera",
  "Salsa boloñesa",
  "Salsa bechamel",
  "Salsa pesto",
  "Salsa carbonara",
  "Salsa cuatro quesos",
  "Salsa de nata y champiñones",
  "Nata para cocinar",
  "Ketchup",
  "Mostaza",
  "Alioli",
  "Salsa brava",
  "Salsa barbacoa",
  "Salsa César",
  "Salsa rosa",
  "Salsa de yogur",
  "Salsa de soja",
  "Salsa teriyaki",
  "Salsa agridulce",
  "Salsa picante (sriracha)",
  "Vinagre de vino",
  "Vinagre balsámico de Módena",
  "Sal",
  "Pimienta negra molida",
  "Pimentón dulce",
  "Pimentón picante",
  "Orégano seco",
  "Comino molido",
  "Canela molida",
  "Curry en polvo",
  "Cúrcuma molida",
  "Ajo en polvo",
  "Hierbas provenzales",
  "Guindilla seca",
  "Ajo",
  "Perejil fresco",
  "Albahaca fresca",
  "Jengibre fresco",
  "Pastilla de caldo",
  "Queso parmesano rallado",
  "Azúcar",
  "Aceite de girasol",
];

describe('dibujos de pasta, salsas y especias', () => {
  it.each(PANTRY_FOODS)('%s tiene su dibujo', (name) => {
    expect(iconForFood(name)).not.toBe('plate');
  });

  it('cada uno con el dibujo que le toca', () => {
    expect(iconForFood('Raviolis con setas y nata')).toBe('pasta');
    expect(iconForFood('Tortellini con nata y jamón')).toBe('pasta');
    expect(iconForFood("Penne all'arrabbiata")).toBe('pasta');
    expect(iconForFood('Tomate frito')).toBe('sauce');
    expect(iconForFood('Ketchup')).toBe('sauce');
    expect(iconForFood('Mayonesa')).toBe('sauce');
    expect(iconForFood('Vinagre de vino')).toBe('sauce');
    expect(iconForFood('Pimentón dulce')).toBe('spice');
    expect(iconForFood('Sal')).toBe('spice');
    expect(iconForFood('Perejil fresco')).toBe('herb');
    expect(iconForFood('Ajo')).toBe('garlic');
  });

  it('no cambia lo que ya había', () => {
    expect(iconForFood('Albóndigas en salsa')).toBe('steak');
    expect(iconForFood('Boquerones en vinagre')).toBe('salmon');
    expect(iconForFood('Pimiento asado')).not.toBe('spice');
    expect(iconForFood('Pollo al ajillo')).toBe('chicken');
    expect(iconForFood('Salmorejo')).toBe('soup');
  });
});
