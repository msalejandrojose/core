import { useRef, useState, type ReactNode } from 'react';
import { IonButton, IonIcon } from '@ionic/react';
import { documentTextOutline } from 'ionicons/icons';
import { apiClient } from '@/api/client';
import { apiMessage } from './format';
import { uploadFile } from './money';
import { MAX_FILE, READABLE } from './quotes-read';
import { Muted } from './ui';

/** El botón de subir presupuestos: los pone a la cola para leerlos. */
export function UploadButton({
  itemId,
  onDone,
  fill,
  children,
}: {
  itemId: string;
  onDone: () => void;
  fill?: 'outline';
  children: ReactNode;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  async function send(files: File[]) {
    const bad = files.find((f) => !READABLE.split(',').includes(f.type));
    if (bad) return setProblem(`«${bad.name}» no es un PDF ni una foto.`);
    const big = files.find((f) => f.size > MAX_FILE);
    if (big)
      return setProblem(`«${big.name}» pesa demasiado: el máximo son 15 MB.`);
    setBusy(true);
    setProblem('');
    try {
      const fileIds: string[] = [];
      for (const f of files) {
        const up = await uploadFile(f);
        if (!up.data)
          return setProblem(apiMessage(up.error, `No se pudo subir ${f.name}`));
        fileIds.push(up.data.id);
      }
      const { error } = await apiClient.POST(
        '/wedding-budget-items/{itemId}/quote-readings',
        { params: { path: { itemId } }, body: { fileIds } },
      );
      if (error) return setProblem(apiMessage(error, 'No se pudieron subir'));
      onDone();
    } catch {
      setProblem('Sin conexión: no se han subido. Probad otra vez.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="bodas-upload">
      <input
        ref={picker}
        type="file"
        accept={READABLE}
        multiple
        hidden
        aria-label="Presupuestos en PDF o foto"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          // Que se pueda volver a elegir el mismo.
          e.target.value = '';
          if (files.length) void send(files);
        }}
      />
      <IonButton
        expand="block"
        fill={fill}
        disabled={busy}
        onClick={() => picker.current?.click()}
      >
        {busy ? 'Subiendo…' : children}
      </IonButton>
      <div role="alert" className="bodas-problem">
        {problem}
      </div>
      <Muted>
        Lo lee una inteligencia artificial de OpenAI, que recibe el archivo
        entero. Antes de guardar nada, lo revisáis vosotros.
      </Muted>
    </div>
  );
}

/** Sin opciones todavía: lo que se gana al subirlos. */
export function UploadCard({
  itemId,
  onDone,
  onByHand,
}: {
  itemId: string;
  onDone: () => void;
  onByHand: () => void;
}) {
  return (
    <>
      <section className="bodas-card bodas-upload-card">
        <IonIcon icon={documentTextOutline} aria-hidden="true" />
        <h2>Subid los presupuestos y os los comparamos</h2>
        <p>Qué incluye cada uno, qué falta y qué dice la letra pequeña.</p>
        <UploadButton itemId={itemId} onDone={onDone}>
          Subir PDF o fotos
        </UploadButton>
        <IonButton expand="block" fill="outline" onClick={onByHand}>
          Apuntar una opción a mano
        </IonButton>
      </section>
    </>
  );
}
