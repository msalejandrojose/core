// Los nombres de la pareja que visita la landing. Se quedan en la página: ni se
// guardan ni se envían.

const EXAMPLE: [string, string] = ['Lucía', 'Marcos'];
let typed: [string, string] = ['', ''];

export const NAMES_EVENT = 'unaly:names';

/** «y» pasa a «e» delante de i- o hi- («Marta e Inés»), salvo si suena «ya», «ye» («nieve y hielo», «Ana y Ian»). */
export function and(next: string): string {
  const plain = next.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return /^h?i(?![aeo])/i.test(plain) ? 'e' : 'y';
}

export function setNames(a: string, b: string): void {
  typed = [a.trim(), b.trim()];
  paint();
  document.dispatchEvent(new CustomEvent(NAMES_EVENT));
}

/** Los que han escrito; si falta alguno, la pareja de ejemplo. */
export function couple(): [string, string] {
  return typed[0] && typed[1] ? typed : EXAMPLE;
}

export function headline(): string {
  const [a, b] = typed;
  if (a && b) return `${a} ${and(b)} ${b} se casan.`;
  if (a || b) return `${a || b} se casa.`;
  return 'Os casáis.';
}

/** Rellena todo lo que lleva `data-names` con la pareja actual. */
export function paint(): void {
  const [a, b] = couple();
  const mine = !!(typed[0] && typed[1]);
  const text: Record<string, string> = {
    both: `${a} ${and(b)} ${b}`,
    amp: `${a} &\u00a0${b}`,
    marks: `${a.charAt(0)} & ${b.charAt(0)}`.toUpperCase(),
    start: mine ? `${a} ${and(b)} ${b}, ¿empezamos?` : '¿Empezamos?',
  };
  document.querySelectorAll<HTMLElement>('[data-names]').forEach((el) => {
    el.textContent = text[el.dataset.names!] ?? '';
    const longest = Math.max(
      ...el.textContent.split(/\s+/).map((w) => w.length),
    );
    el.style.setProperty('--letters', String(longest));
  });
}
