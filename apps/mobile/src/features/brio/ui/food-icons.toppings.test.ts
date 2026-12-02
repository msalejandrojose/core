import { describe, expect, it } from 'vitest';
import { iconForFood } from './food-icons.data';

/** Dibujos del creador de tostadas: lo que va encima tiene el suyo, sin quitarle el sitio al plato. */
describe('iconForFood · ingredientes de tostada', () => {
  it('jamón, queso, tomate y burrito tienen dibujo propio', () => {
    expect(iconForFood('Jamón serrano')).toBe('ham');
    expect(iconForFood('Jamón cocido (york)')).toBe('ham');
    expect(iconForFood('Bacon')).toBe('ham');
    expect(iconForFood('Queso manchego curado')).toBe('cheese');
    expect(iconForFood('Queso crema')).toBe('cheese');
    expect(iconForFood('Tomate natural rallado')).toBe('tomato');
    expect(iconForFood('Tomate en rodajas')).toBe('tomato');
    expect(iconForFood('Burrito de pollo')).toBe('burrito');
  });

  it('el plato sigue mandando sobre lo que lleva', () => {
    expect(iconForFood('Tostada con tomate y queso fresco')).toBe('toast');
    expect(iconForFood('Bocadillo de jamón')).toBe('sandwich');
    expect(iconForFood('Arepa de queso')).toBe('arepa');
    expect(iconForFood('Ensalada de tomate')).toBe('salad');
    expect(iconForFood('Tacos de pescado')).toBe('taco');
  });

  it('«té» es café, pero «aceite» no', () => {
    expect(iconForFood('Aceite de oliva virgen extra')).toBe('oil');
    expect(iconForFood('Té verde')).toBe('coffee');
    expect(iconForFood('Café con leche')).toBe('coffee');
  });
});
