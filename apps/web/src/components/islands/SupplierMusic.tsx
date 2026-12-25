import { useState, type ReactNode } from 'react';
import type { DjMusic, DjSong } from '../../lib/supplier-day';

// La música, para quien la pone: lo que no puede sonar, cómo quieren la fiesta,
// los momentos y las peticiones de los invitados. Los colores salen de
// variables: hay modo oscuro para la cabina.

const card = 'rounded-2xl border border-(--line) bg-(--card)';
const title = 'm-0 text-lg font-extrabold';
const HOUR = 3_600_000;

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
  });

const line = (s: DjSong) => [s.title, s.artist].filter(Boolean).join(' - ');

export default function SupplierMusic({
  music,
  isDay,
  now,
  readOnly,
  onPlayed,
}: {
  music: DjMusic;
  /** Es el día de la boda: las peticiones, lo primero. */
  isDay: boolean;
  now: string;
  /** La mira la organización o los novios. */
  readOnly: boolean;
  onPlayed: (songId: string, played: boolean) => void;
}) {
  const { songs, banned, note, moments, startsAt, relieves } = music;
  const rows = [
    ...(startsAt && relieves
      ? [
          {
            name: 'Empiezas tú',
            at: startsAt,
            song: `Relevo de ${relieves}`,
            tip: null,
          },
        ]
      : []),
    ...moments.map((m) => ({
      ...m,
      song: m.song ?? (isDay ? 'Sin elegir, a tu gusto' : 'Sin elegir todavía'),
    })),
  ].sort((a, b) =>
    a.at && b.at ? a.at.localeCompare(b.at) : Number(!a.at) - Number(!b.at),
  );
  return (
    <div className="flex flex-wrap items-start gap-x-10 gap-y-6">
      <div
        className={`flex min-w-0 flex-[1_1_300px] flex-col gap-4 ${isDay && songs ? 'order-2' : ''}`}
      >
        {banned.length > 0 && (
          <Box name="Que no suene">
            <p className="m-0 mt-1.5 font-bold break-words">
              {banned.join(', ')}
            </p>
          </Box>
        )}
        {note && (
          <Box name="Cómo quieren la fiesta">
            <p className="m-0 mt-1.5 break-words whitespace-pre-line">{note}</p>
          </Box>
        )}
        {rows.length > 0 && (
          <section>
            <h2 className="m-0 mb-2 text-xl font-extrabold">Momentos</h2>
            <ul className={`m-0 list-none px-[18px] py-0 ${card}`}>
              {rows.map((m, i) => (
                <li
                  key={i}
                  className="flex gap-3.5 border-t border-(--line) py-3.5 first:border-t-0"
                >
                  <span className="w-14 flex-none text-lg font-extrabold tabular-nums">
                    {m.at && time(m.at)}
                  </span>
                  <div className="min-w-0 flex-1 break-words">
                    <div className="text-[15px] text-(--soft)">{m.name}</div>
                    <div className="text-[17px] leading-snug font-extrabold">
                      {m.song}
                    </div>
                    {m.tip && <div className="mt-0.5 text-[15px]">{m.tip}</div>}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      {songs && (
        <Requests
          songs={songs}
          now={now}
          readOnly={readOnly}
          onPlayed={onPlayed}
        />
      )}
    </div>
  );
}

const Box = ({ name, children }: { name: string; children: ReactNode }) => (
  <section className={`px-[18px] py-4 ${card}`}>
    <h2 className={title}>{name}</h2>
    {children}
  </section>
);

function Requests({
  songs,
  now,
  readOnly,
  onPlayed,
}: {
  songs: DjSong[];
  now: string;
  readOnly: boolean;
  onPlayed: (songId: string, played: boolean) => void;
}) {
  const [copied, setCopied] = useState<'done' | 'failed'>();
  const played = songs.filter((s) => s.played).length;
  return (
    <section className="min-w-0 flex-[1.5_1_320px]">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div>
          <h2 className="m-0 text-xl font-extrabold">Peticiones</h2>
          <p role="status" className="m-0 text-[15px] text-(--soft)">
            {songs.length === 1 ? '1 canción' : `${songs.length} canciones`}
            {played > 0 &&
              `, ${played === 1 ? 'ha sonado 1' : `han sonado ${played}`}`}
          </p>
        </div>
        {songs.length > 0 && 'clipboard' in navigator && (
          <button
            type="button"
            className="min-h-11 rounded-xl border border-(--soft) bg-transparent px-4 text-[15px] font-extrabold text-(--ink)"
            onClick={() =>
              void navigator.clipboard
                .writeText(songs.map(line).join('\n'))
                .then(
                  () => setCopied('done'),
                  () => setCopied('failed'),
                )
            }
          >
            <span aria-live="polite">
              {copied === 'done'
                ? 'Lista copiada'
                : copied === 'failed'
                  ? 'No se ha podido copiar'
                  : 'Copiar la lista'}
            </span>
          </button>
        )}
      </div>
      {songs.length === 0 ? (
        <p className={`m-0 px-[18px] py-4 ${card}`}>
          Aún no ha pedido nadie. Las que pidan los invitados saldrán aquí.
        </p>
      ) : (
        <ul className={`m-0 list-none px-[18px] py-0 ${card}`}>
          {songs.map((s) => (
            <Song
              key={s.id}
              s={s}
              now={now}
              readOnly={readOnly}
              onPlayed={onPlayed}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function Song({
  s,
  now,
  readOnly,
  onPlayed,
}: {
  s: DjSong;
  now: string;
  readOnly: boolean;
  onPlayed: (songId: string, played: boolean) => void;
}) {
  const recent = s.liveAt && Date.parse(now) - Date.parse(s.liveAt) < HOUR;
  const tag = s.played
    ? ''
    : [
        s.liveAt &&
          `${recent ? 'Recién pedida,' : 'Pedida en la fiesta,'} ${time(s.liveAt)}`,
        s.mustPlay && 'Que no falte',
      ]
        .filter(Boolean)
        .join('. ');
  const who =
    s.votes > 1 || !s.by
      ? s.votes > 0 && `${s.votes} ${s.votes === 1 ? 'voto' : 'votos'}`
      : `de ${s.by}`;
  return (
    <li className="flex items-center gap-1.5 border-t border-(--line) py-3 first:border-t-0">
      <div className="min-w-0 flex-1 break-words">
        {tag && (
          <div className="text-sm font-extrabold text-(--accent)">{tag}</div>
        )}
        <div
          className={`text-lg leading-snug font-extrabold ${s.played ? 'text-(--soft) line-through' : ''}`}
        >
          {s.title}
        </div>
        <div className="text-[15px] text-(--soft)">
          {[s.artist, who].filter(Boolean).join(', ')}
        </div>
        {!s.played &&
          s.notes.map((n, i) => (
            <div key={i} className="mt-0.5 text-[15px]">
              «{n.text}», de {n.who}
            </div>
          ))}
      </div>
      <a
        href={`https://open.spotify.com/search/${encodeURIComponent([s.title, s.artist].filter(Boolean).join(' '))}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Buscar ${s.title} en Spotify`}
        className="flex size-11 flex-none items-center justify-center text-(--ink)"
      >
        <Icon size={22}>
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-4-4" />
        </Icon>
      </a>
      {!readOnly && (
        <button
          type="button"
          aria-pressed={s.played}
          aria-label={`Ya ha sonado ${s.title}`}
          onClick={() => onPlayed(s.id, !s.played)}
          className={`flex size-[52px] flex-none items-center justify-center rounded-full border-[1.5px] p-0 ${
            s.played
              ? 'border-(--accent) bg-(--accent) text-(--on)'
              : 'border-(--soft) bg-transparent text-(--soft)'
          }`}
        >
          <Icon size={24}>
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </Icon>
        </button>
      )}
    </li>
  );
}

const Icon = ({ size, children }: { size: number; children: ReactNode }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);
