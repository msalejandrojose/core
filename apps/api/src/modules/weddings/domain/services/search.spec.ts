import { searchWords } from './search';

describe('searchWords', () => {
  it('trata igual «Irene y Raúl» e «Irene & Raúl»', () => {
    expect(searchWords('Irene y Raúl')).toEqual(['Irene', 'Raúl']);
    expect(searchWords(' Irene & Raúl ')).toEqual(['Irene', 'Raúl']);
    expect(searchWords('Noa e Inés')).toEqual(['Noa', 'Inés']);
    expect(searchWords(undefined)).toEqual([]);
  });
});
