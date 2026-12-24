import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  changeText,
  deadline,
  deliveriesHint,
  type Deliveries,
  type Delivery,
} from './deliveries';

const item = (over: Partial<Delivery>): Delivery => ({
  kind: 'GUESTS',
  status: 'TODO',
  dueDate: '2027-06-05',
  customDueDate: false,
  defaultDueDate: '2027-06-05',
  progress: { done: 1, total: 2, missing: 1 },
  deliveredAt: null,
  deliveredBy: null,
  acknowledgedAt: null,
  acknowledgedBy: null,
  reopened: false,
  changes: [],
  revision: 'x',
  ...over,
});
const all = (...items: Delivery[]) => ({ items }) as Deliveries;

describe('entregas a la finca', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2027, 5, 1, 12));
  });
  afterEach(() => vi.useRealTimers());

  it('dice el plazo con sus días', () => {
    expect(deadline(item({}))).toBe('Hasta el sábado 5 jun · quedan 4 días');
    expect(deadline(item({ dueDate: '2027-06-01' }))).toBe(
      'El plazo acaba hoy',
    );
    expect(deadline(item({ dueDate: '2027-05-30' }))).toBe(
      'Era para el 30 may',
    );
    expect(deadline(item({ dueDate: null }))).toBe('Sin fecha límite');
  });

  it('en el inicio manda lo que va tarde, y luego lo próximo', () => {
    const next = item({ kind: 'MENUS', dueDate: '2027-06-20' });
    expect(deliveriesHint(all(item({ status: 'LATE' }), next))).toEqual({
      text: '1 fuera de plazo',
      hot: true,
    });
    expect(deliveriesHint(all(item({ status: 'DELIVERED' }), next))).toEqual({
      text: 'Menús, antes del 20 jun',
      hot: false,
    });
    expect(deliveriesHint(all(item({ status: 'CHANGED' })))).toEqual({
      text: 'Todo entregado',
      hot: false,
    });
  });

  it('explica cada cambio', () => {
    const c = {
      guestId: 'g1',
      label: 'Ana',
      before: 'Gluten',
      after: 'Nueces',
      group: null,
      table: null,
      diet: null,
    };
    expect(changeText({ ...c, type: 'CHANGED' })).toBe(
      'Antes: Gluten. Ahora: Nueces',
    );
    expect(changeText({ ...c, type: 'REMOVED', after: 'No viene' })).toBe(
      'Antes: Gluten. Ahora: No viene',
    );
    expect(changeText({ ...c, type: 'ADDED', before: null })).toBe(
      'Ahora: Nueces',
    );
  });
});
