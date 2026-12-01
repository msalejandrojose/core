import { describe, expect, it } from 'vitest';
import { dayInMonth, monthCells, monthStart, shiftMonth } from './month';

describe('calendario del mes', () => {
  it('pasa de un mes a otro, también entre años', () => {
    expect(shiftMonth('2026-12-01', 1)).toBe('2027-01-01');
    expect(shiftMonth('2026-01-01', -1)).toBe('2025-12-01');
    expect(monthStart('2026-11-17')).toBe('2026-11-01');
  });

  it('empieza en lunes: diciembre de 2026 arranca en martes y tiene 31 días', () => {
    const cells = monthCells('2026-12-01');
    expect(cells.slice(0, 2)).toEqual([null, '2026-12-01']);
    expect(cells.filter(Boolean)).toHaveLength(31);
    expect(cells[cells.length - 1]).toBe('2026-12-31');
  });

  it('un mes que empieza en lunes no lleva huecos', () => {
    expect(monthCells('2026-06-01')[0]).toBe('2026-06-01');
  });

  it('al cambiar de mes se mantiene el día, sin pasar del fin de mes ni de hoy', () => {
    expect(dayInMonth('2026-02-01', '2026-01-31', '2026-12-01')).toBe('2026-02-28');
    expect(dayInMonth('2026-10-01', '2026-11-17', '2026-12-01')).toBe('2026-10-17');
    expect(dayInMonth('2026-12-01', '2026-11-30', '2026-12-01')).toBe('2026-12-01');
  });
});
