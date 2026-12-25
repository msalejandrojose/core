import { describe, expect, it } from 'vitest';
import {
  menuNote,
  portalHint,
  tablesNote,
  validPhone,
  type Portal,
} from './portal';

const portal = (x: Partial<Portal> = {}) =>
  ({
    showMenu: false,
    showTables: false,
    moments: [],
    attending: 10,
    menus: 1,
    menusWithoutDishes: 0,
    tables: 2,
    withoutMenu: 0,
    withoutTable: 0,
    ...x,
  }) as Portal;

describe('web de los invitados', () => {
  it('avisa de lo que falta antes de publicar', () => {
    expect(menuNote(portal({ menus: 0 }))).toBe('Aún no hay menús.');
    expect(menuNote(portal({ withoutMenu: 1 }))).toContain('1 persona que');
    expect(menuNote(portal({ menusWithoutDishes: 2 }))).toContain('2 menús');
    expect(tablesNote(portal({ withoutTable: 3 }))).toContain('3 personas que');
    expect(tablesNote(portal())).toContain('nombre de la suya');
  });

  it('el teléfono tiene que poder marcarse', () => {
    for (const ok of ['600 111 222', '+33 6 12 34 56 78', '(955) 12-34-56'])
      expect(validPhone(ok)).toBe(true);
    for (const no of ['mi hermana 123', '123', '', '600111222 ext 3'])
      expect(validPhone(no)).toBe(false);
  });

  it('la portada resume lo publicado', () => {
    expect(portalHint(portal())).toBe('Por rellenar');
    expect(portalHint(portal({ dressCode: 'Cóctel' }))).toContain('ocultos');
    expect(portalHint(portal({ showMenu: true, showTables: true }))).toBe(
      'Ya ven menú y mesas',
    );
  });
});
