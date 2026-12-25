import { describe, expect, it } from 'vitest';
import {
  choiceFilters,
  filterChoices,
  siteBase,
  siteHint,
  typedSlug,
  type Site,
  type SiteChoices,
} from './site';

const site = (p: Partial<Site>) =>
  ({
    slug: 'ana-y-luis',
    url: 'https://bodas.test/boda/ana-y-luis',
    ...p,
  }) as Site;

describe('la web de la boda', () => {
  it('resume cómo está para la portada', () => {
    expect(siteHint(null)).toBe('Para vuestros invitados');
    expect(siteHint(site({ isPublished: false }))).toBe('Sin publicar');
    expect(siteHint(site({ isPublished: true, accounts: 0 }))).toBe(
      'Publicada',
    );
    expect(siteHint(site({ isPublished: true, accounts: 1 }))).toBe(
      'Publicada · 1 cuenta',
    );
  });

  it('enseña la dirección como quedará al escribirla', () => {
    expect(siteBase(site({}))).toBe('bodas.test/boda/');
    expect(typedSlug('Ana & Luís 2027')).toBe('ana-luis-2027');
    // A medio escribir se puede seguir: el guion del final se queda.
    expect(typedSlug('ana ')).toBe('ana-');
  });

  it('filtra lo que ha elegido cada uno', () => {
    const c = {
      menus: [
        { id: 'a', name: 'Tajo' },
        { id: 'b', name: 'Vegano' },
      ],
      guests: [
        { guestId: '1', menuId: 'a' },
        { guestId: '2', menuId: 'a' },
        { guestId: '3', menuId: null },
      ],
    } as SiteChoices;
    expect(choiceFilters(c).map((f) => f.label)).toEqual([
      'Todos',
      'Tajo 2',
      'Sin elegir 1',
    ]);
    expect(filterChoices(c, 'NONE').map((g) => g.guestId)).toEqual(['3']);
    expect(filterChoices(c, 'a')).toHaveLength(2);
    expect(filterChoices(c, 'ALL')).toHaveLength(3);
  });
});
