import {
  drawingFor,
  type Drawing,
  type GuestGift,
} from '../../lib/wedding-gifts';

// Los dibujos de los regalos sin foto, con los colores del estilo de la web.

const fill = (d: string, color: string) => (
  <path key={d} d={d} fill={`var(--${color})`} />
);
const line = (d: string, color: string, width = 4) => (
  <path
    key={d}
    d={d}
    fill="none"
    stroke={`var(--${color})`}
    strokeWidth={width}
    strokeLinecap="round"
    strokeLinejoin="round"
  />
);

const ART: Record<Drawing, React.ReactNode> = {
  trip: [
    fill('M250 58m-28 0a28 28 0 1 0 56 0a28 28 0 1 0-56 0', 'sun'),
    fill('M-10 160L96 52Q110 44 124 52L236 160Z', 'mid'),
    fill(
      'M96 52Q110 44 124 52L146 74L132 70L122 82L110 70L98 82L88 70L75 74Z',
      'house',
    ),
    fill('M0 150Q90 132 180 148T320 142V200H0Z', 'ground'),
  ],
  stay: [
    fill('M0 156H320V200H0Z', 'ground'),
    fill('M86 96h148v64H86z', 'house'),
    fill('M62 100Q92 92 108 62H212Q228 92 258 100Z', 'roof'),
    fill('M100 112h34v48h-34zM143 112h34v48h-34zM186 112h34v48h-34z', 'light'),
    line(
      'M117 112v48M100 136h34M160 112v48M143 136h34M203 112v48M186 136h34',
      'roof',
      2,
    ),
    fill('M52 116q12-6 24 0v22q-12 6-24 0z', 'accent'),
    line('M64 112V98', 'trunk', 3),
  ],
  dinner: [
    fill('M96 104H224Q220 158 184 164H136Q100 158 96 104Z', 'accent'),
    fill('M138 164h44v8h-44z', 'accent'),
    fill('M96 104Q160 84 224 104Q160 122 96 104Z', 'house'),
    line('M196 100L268 48M184 98L250 38', 'trunk', 5),
    line('M136 74q-9-11 0-22t0-22M162 72q-9-11 0-22t0-22', 'mid'),
  ],
  coffee: [
    fill('M132 104h56l12 62h-80z', 'mid'),
    fill('M126 98h68v8h-68z', 'trunk'),
    fill('M134 98L124 50H196L186 98Z', 'house'),
    fill('M120 50h80l-8-12h-64z', 'mid'),
    fill('M154 28h12v10h-12z', 'trunk'),
    line('M196 56h26v36h-10', 'trunk', 7),
    fill('M124 52l-16-4 18 20z', 'house'),
  ],
  dishes: [
    fill('M70 144h180q-10 22-40 22H110q-30 0-40-22z', 'roof'),
    fill('M80 128h160q-8 18-34 18h-92q-26 0-34-18z', 'house'),
    fill('M90 112h140q-8 18-30 18h-80q-22 0-30-18z', 'mid'),
    fill('M112 66h96q-2 44-34 46h-28q-32-2-34-46z', 'roof'),
    fill('M112 66q48-14 96 0q-48 12-96 0z', 'house'),
  ],
  envelope: [
    fill('M84 60h152v100H84z', 'house'),
    line('M84 62L160 118L236 62', 'mid'),
    fill(
      'M160 138c-16-10-24-18-24-28a12 12 0 0 1 24-5a12 12 0 0 1 24 5c0 10-8 18-24 28z',
      'accent',
    ),
  ],
  box: [
    fill('M100 92h120v76H100z', 'house'),
    fill('M90 70h140v26H90z', 'mid'),
    fill('M150 70h20v98h-20z', 'accent'),
    line(
      'M160 68C140 40 112 40 118 56S146 68 160 68S196 72 202 56S180 40 160 68',
      'accent',
      6,
    ),
  ],
};

export default function GiftDrawing({
  gift,
}: {
  gift: Pick<GuestGift, 'name' | 'kind'>;
}) {
  return (
    <svg
      viewBox="0 0 320 200"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      {ART[drawingFor(gift)]}
    </svg>
  );
}
