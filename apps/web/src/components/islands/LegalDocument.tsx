import { useCallback, useEffect, useState } from 'react';
import {
  fetchLegal,
  type LegalBlock,
  type LegalDocument as Doc,
  type LegalKind,
} from '../../lib/legal';

const day = new Intl.DateTimeFormat('es-ES', { dateStyle: 'long' });

type State =
  { status: 'loading' | 'error' | 'missing' } | { status: 'ok'; doc: Doc };

/**
 * Texto legal publicado. Se lee de la API al abrir la página, para que una
 * versión nueva salga sin volver a generar la web.
 */
export default function LegalDocument({ kind }: { kind: LegalKind }) {
  const [state, setState] = useState<State>({ status: 'loading' });

  const load = useCallback(() => {
    setState({ status: 'loading' });
    fetchLegal(kind)
      .then((doc) =>
        setState(doc ? { status: 'ok', doc } : { status: 'missing' }),
      )
      .catch(() => setState({ status: 'error' }));
  }, [kind]);
  useEffect(load, [load]);

  if (state.status !== 'ok') {
    if (state.status === 'loading') return <p role="status">Cargando…</p>;
    if (state.status === 'missing')
      return <p>Estamos preparando este texto. Todavía no está publicado.</p>;
    return (
      <>
        <p>No hemos podido cargar el texto. Revisa tu conexión.</p>
        <button type="button" className="legal__button" onClick={load}>
          Reintentar
        </button>
      </>
    );
  }

  const { doc } = state;
  return (
    <>
      <p className="legal__version">
        Versión {doc.version}.0 · {day.format(new Date(doc.publishedAt))}
      </p>
      {doc.next && (
        <div className="legal__next" id="version-nueva">
          <p>
            <strong>
              El {day.format(new Date(doc.next.effectiveAt))} empieza a valer la
              versión {doc.next.version}.0.
            </strong>{' '}
            Hasta entonces vale la de ahora, que está debajo.
          </p>
          {doc.next.changeNote && (
            <p style={{ whiteSpace: 'pre-line' }}>{doc.next.changeNote}</p>
          )}
          <details>
            <summary>Leer la versión nueva</summary>
            <Blocks blocks={doc.next.blocks} />
          </details>
        </div>
      )}
      <Blocks blocks={doc.blocks} />
      {kind === 'DPA' && (
        <div className="legal__sign">
          <p>Por Unaly (nombre, cargo, fecha y firma):</p>
          <p>
            Por la finca (razón social, NIF, domicilio, nombre y cargo de quien
            firma, fecha y firma):
          </p>
        </div>
      )}
      <button
        type="button"
        className="legal__button"
        onClick={() => window.print()}
      >
        Imprimir o guardar en PDF
      </button>
    </>
  );
}

function Blocks({ blocks }: { blocks: LegalBlock[] }) {
  return blocks.map((b, i) =>
    b.type === 'HEADING' ? (
      <h2 key={i}>{b.text}</h2>
    ) : b.type === 'ITEM' ? (
      <p key={i} className="legal__item">
        {b.text}
      </p>
    ) : (
      <p key={i}>{b.text}</p>
    ),
  );
}
