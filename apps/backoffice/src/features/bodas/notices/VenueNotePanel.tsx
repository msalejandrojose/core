import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Panel, Pill } from '../components/kit';
import { formatDateTime } from '../format';
import { useSaveVenueNote, useVenueNote, type VenueNote } from './api';

const MAX = 1000;

/**
 * Aviso que la finca deja fijado arriba en los avisos de los novios. Lo escribe
 * la gerencia; el resto solo lo lee, y si no hay ninguno no ocupa sitio.
 */
export function VenueNotePanel({ weddingId }: { weddingId: string }) {
  const { data } = useVenueNote(weddingId);
  if (!data || (!data.canEdit && !data.body)) return null;
  return (
    <Panel
      title="Aviso fijado para los novios"
      action={data.body && <Pill tone="blue">Publicado</Pill>}
    >
      {data.canEdit ? (
        <Editor key={data.publishedAt} weddingId={weddingId} note={data} />
      ) : (
        <p className="text-sm whitespace-pre-line">{data.body}</p>
      )}
      {data.publishedAt && (
        <p className="text-muted-foreground text-xs">
          {data.venueName} · {formatDateTime(data.publishedAt)}
        </p>
      )}
    </Panel>
  );
}

function Editor({ weddingId, note }: { weddingId: string; note: VenueNote }) {
  const [text, setText] = useState(note.body ?? '');
  const save = useSaveVenueNote(weddingId);
  function submit(e: FormEvent) {
    e.preventDefault();
    save.mutate(text.trim());
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <p className="text-muted-foreground text-sm">
        Lo ven siempre arriba en los avisos de su app, y les llega un aviso al
        publicarlo. También lo ve la organización.
      </p>
      <Textarea
        aria-label="Aviso para los novios"
        rows={3}
        maxLength={MAX}
        placeholder="El sábado los proveedores entran por la puerta norte desde las 9:00."
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          disabled={save.isPending || !text.trim() || text.trim() === note.body}
        >
          {note.body ? 'Publicar cambios' : 'Publicar aviso'}
        </Button>
        {note.body && (
          <Button
            type="button"
            variant="ghost"
            disabled={save.isPending}
            onClick={() => save.mutate(null)}
          >
            Quitar aviso
          </Button>
        )}
      </div>
    </form>
  );
}
