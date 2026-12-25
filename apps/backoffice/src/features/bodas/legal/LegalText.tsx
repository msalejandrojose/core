import { Loader2 } from 'lucide-react';
import type { ReactNode } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatDay } from '../format';
import {
  useLegalDocument,
  versionName,
  type LegalBlock,
  type LegalKind,
} from './api';

/** Texto legal por bloques; los puntos seguidos van en una misma lista. */
export function LegalText({ blocks }: { blocks: LegalBlock[] }) {
  const out: ReactNode[] = [];
  let items: string[] = [];
  const flush = () => {
    if (!items.length) return;
    out.push(
      <ul key={`l${out.length}`} className="flex list-disc flex-col gap-1 pl-5">
        {items.map((t, i) => (
          <li key={i}>{t}</li>
        ))}
      </ul>,
    );
    items = [];
  };
  for (const b of blocks) {
    if (b.type === 'ITEM') {
      items.push(b.text);
      continue;
    }
    flush();
    out.push(
      b.type === 'HEADING' ? (
        <h3 key={out.length} className="text-foreground mt-2 font-bold">
          {b.text}
        </h3>
      ) : (
        <p key={out.length}>{b.text}</p>
      ),
    );
  }
  flush();
  return (
    <div className="text-body flex flex-col gap-2 text-[15px] leading-relaxed break-words">
      {out}
    </div>
  );
}

/** Texto publicado, en un diálogo. */
export function LegalDocumentDialog({
  kind,
  title,
  onClose,
}: {
  kind: LegalKind;
  title: string;
  onClose: () => void;
}) {
  const { data, isLoading } = useLegalDocument(kind);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[85svh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {data
              ? `Versión ${versionName(data.version)} · ${formatDay(data.publishedAt)}`
              : isLoading
                ? 'Cargando…'
                : 'Este texto todavía no está publicado.'}
          </DialogDescription>
        </DialogHeader>
        {isLoading && <Loader2 className="animate-spin" size={20} />}
        {data && <LegalText blocks={data.blocks} />}
      </DialogContent>
    </Dialog>
  );
}
