import { useCallback, useEffect, useRef, useState } from 'react';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonItem,
  IonLabel,
  IonList,
  IonModal,
  IonSpinner,
  IonTextarea,
  IonTitle,
  IonToggle,
  IonToolbar,
  useIonAlert,
  useIonViewWillEnter,
} from '@ionic/react';
import { openOutline } from 'ionicons/icons';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ux';
import { toast } from '@/lib/toast';
import { apiMessage, dateTime, hour } from './format';
import {
  menuNote,
  PORTAL_TEXTS,
  savePortal,
  tablesNote,
  usePortal,
  validPhone,
  type Portal,
  type PortalPatch,
} from './portal';
import { Muted, Pill, Screen, SectionTitle } from './ui';
import { useBackCloses } from './use-back-closes';
import { useMyWedding } from './use-my-wedding';

const EVERYONE =
  'Lo ven todos, hayan respondido o no, menos quien ha dicho que no viene.';

type Field = (typeof PORTAL_TEXTS)[number] | 'contact';

/**
 * Lo que ven los invitados en su enlace: qué se publica (menú, mesas y
 * momentos del día) y los textos que escriben los novios. Los interruptores
 * guardan al momento; los textos, en su ficha.
 */
export default function GuestPortalPage() {
  const wedding = useMyWedding();
  const weddingId = wedding.status === 'ok' ? wedding.wedding.id : undefined;
  const { data, setData, error, reload } = usePortal(weddingId);
  const [editing, setEditing] = useState<Field | null>(null);
  // Con dos toques seguidos, la respuesta del primero no deshace el segundo.
  const last = useRef(0);

  useIonViewWillEnter(() => {
    if (weddingId) void reload();
  });

  async function change(next: Partial<Portal>, body: PortalPatch) {
    if (!data || !weddingId) return;
    const turn = ++last.current;
    setData({ ...data, ...next });
    let problem: unknown;
    try {
      const res = await savePortal(weddingId, body);
      if (res.data) {
        if (turn === last.current) setData(res.data);
        return;
      }
      problem = res.error;
    } catch {
      problem = { message: 'Sin conexión: no se ha guardado' };
    }
    toast.warning(apiMessage(problem, 'No se pudo guardar'));
    setData(data);
    void reload();
  }

  const shell = (children: React.ReactNode) => (
    <Screen title="Web de invitados" back="/tabs/home" onRefresh={reload}>
      {children}
    </Screen>
  );
  if (wedding.status === 'none')
    return shell(<EmptyState title="No tenéis una boda enlazada" />);
  if (error && !data)
    return shell(<ErrorState onRetry={() => void reload()} />);
  if (!data || !weddingId) return shell(<SkeletonList rows={6} />);

  const days = new Set(
    data.moments.map((m) => new Date(m.startsAt).toDateString()),
  );

  return shell(
    <>
      {data.isOver && (
        <Pill tone="amber">La boda ya ha pasado: ya no se enseña</Pill>
      )}
      <p style={{ margin: '4px 4px 0', fontSize: 'var(--fs-md)' }}>
        Es el mismo enlace con el que confirman: ahí ven cómo llegar y todo lo
        que publiquéis aquí.
      </p>
      <IonButton
        fill="outline"
        href={data.previewUrl}
        target="_blank"
        rel="noreferrer"
      >
        <IonIcon slot="start" icon={openOutline} aria-hidden="true" />
        Ver lo que ven
      </IonButton>

      <SectionTitle>Para quien ha confirmado</SectionTitle>
      <IonList inset style={{ margin: 0 }}>
        <Switch
          title="Su menú"
          note={menuNote(data)}
          checked={data.showMenu}
          disabled={!data.canEdit || (!data.menus && !data.showMenu)}
          onChange={(showMenu) => void change({ showMenu }, { showMenu })}
        />
        <Switch
          title="Su mesa"
          note={tablesNote(data)}
          checked={data.showTables}
          disabled={!data.canEdit || (!data.tables && !data.showTables)}
          onChange={(showTables) => void change({ showTables }, { showTables })}
        />
      </IonList>

      <SectionTitle>El programa del día</SectionTitle>
      <div style={{ paddingInline: 4 }}>
        <Muted>{EVERYONE}</Muted>
      </div>
      {data.moments.length ? (
        <IonList inset style={{ margin: 0 }}>
          {data.moments.map((m) => (
            <Switch
              key={m.id}
              title={m.title}
              note={[
                days.size > 1 ? dateTime(m.startsAt) : hour(m.startsAt),
                m.place,
              ]
                .filter(Boolean)
                .join(' · ')}
              checked={m.visible}
              disabled={!data.canEdit}
              onChange={(visible) =>
                void change(
                  {
                    moments: data.moments.map((x) =>
                      x.id === m.id ? { ...x, visible } : x,
                    ),
                  },
                  { moments: [{ id: m.id, visible }] },
                )
              }
            />
          ))}
        </IonList>
      ) : (
        <Muted>
          Cuando el cronograma tenga momentos, elegiréis aquí cuáles ven los
          invitados.
        </Muted>
      )}

      <SectionTitle>Lo que les contáis</SectionTitle>
      <div style={{ paddingInline: 4 }}>
        <Muted>{EVERYONE}</Muted>
      </div>
      <IonList inset style={{ margin: 0 }}>
        {PORTAL_TEXTS.map((t) => (
          <TextRow
            key={t.key}
            title={t.title}
            note={t.key === 'gifts' ? 'Solo quien ha confirmado' : undefined}
            value={data[t.key]}
            canEdit={data.canEdit}
            onOpen={() => setEditing(t)}
          />
        ))}
        <TextRow
          title="A quién preguntar"
          value={
            [data.contactName, data.contactPhone].filter(Boolean).join(' · ') ||
            null
          }
          canEdit={data.canEdit}
          onOpen={() => setEditing('contact')}
        />
      </IonList>
      <Muted>
        Lo que dejéis vacío no aparece. La dirección es la de la finca
        {data.address
          ? `: ${data.address}.`
          : '; si falta, pedidla a la organización.'}
      </Muted>

      <TextModal
        field={editing}
        data={data}
        weddingId={weddingId}
        onClose={() => setEditing(null)}
        onSaved={(p) => {
          last.current++;
          setData(p);
        }}
      />
    </>,
  );
}

function Switch({
  title,
  note,
  checked,
  disabled,
  onChange,
}: {
  title: string;
  note: string;
  checked: boolean;
  disabled: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <IonItem lines="inset">
      <IonToggle
        className="bodas-switch"
        checked={checked}
        disabled={disabled}
        justify="space-between"
        onIonChange={(e) => onChange(e.detail.checked)}
      >
        <div style={{ padding: '10px 0' }}>
          <div style={{ fontWeight: 700 }}>{title}</div>
          <Muted>{note}</Muted>
        </div>
      </IonToggle>
    </IonItem>
  );
}

function TextRow({
  title,
  note,
  value,
  canEdit,
  onOpen,
}: {
  title: string;
  note?: string;
  value: string | null;
  canEdit: boolean;
  onOpen: () => void;
}) {
  return (
    <IonItem
      lines="inset"
      button={canEdit}
      detail={canEdit}
      onClick={canEdit ? onOpen : undefined}
    >
      <IonLabel className="ion-text-wrap">
        <div style={{ fontWeight: 700 }}>{title}</div>
        <p style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>
          {value ?? 'Sin rellenar'}
        </p>
        {note && <Muted>{note}</Muted>}
      </IonLabel>
    </IonItem>
  );
}

function TextModal({
  field,
  data,
  weddingId,
  onClose,
  onSaved,
}: {
  field: Field | null;
  data: Portal;
  weddingId: string;
  onClose: () => void;
  onSaved: (p: Portal) => void;
}) {
  const dirty = useRef(false);
  const setDirty = useCallback((v: boolean) => {
    dirty.current = v;
  }, []);
  const [alert] = useIonAlert();
  const title =
    field === 'contact' ? 'Contacto' : (field?.short ?? field?.title);
  const modal = useRef<HTMLIonModalElement>(null);
  const dismiss = useCallback(() => void modal.current?.dismiss(), []);
  useBackCloses(!!field, dismiss);

  const canDismiss = () =>
    new Promise<boolean>((resolve) => {
      if (!dirty.current) {
        resolve(true);
        return;
      }
      void alert({
        header: '¿Salir sin guardar?',
        message: 'Se perderá lo que habéis escrito.',
        buttons: [
          { text: 'Seguir editando', role: 'cancel' },
          { text: 'Salir sin guardar', role: 'destructive' },
        ],
        onDidDismiss: (e) => {
          const leave = e.detail.role === 'destructive';
          // Al cerrarse, el modal vuelve a preguntar si puede.
          if (leave) dirty.current = false;
          resolve(leave);
        },
      });
    });

  return (
    <IonModal
      ref={modal}
      isOpen={!!field}
      htmlAttributes={{ 'aria-label': title ?? 'Editar' }}
      canDismiss={canDismiss}
      onDidDismiss={onClose}
    >
      {field && (
        <TextForm
          field={field}
          title={title!}
          data={data}
          weddingId={weddingId}
          onDirty={setDirty}
          onSaved={onSaved}
        />
      )}
    </IonModal>
  );
}

function TextForm({
  field,
  title,
  data,
  weddingId,
  onDirty,
  onSaved,
}: {
  field: Field;
  title: string;
  data: Portal;
  weddingId: string;
  onDirty: (dirty: boolean) => void;
  onSaved: (p: Portal) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [text, setText] = useState(
    field === 'contact' ? '' : (data[field.key] ?? ''),
  );
  const [name, setName] = useState(data.contactName ?? '');
  const [phone, setPhone] = useState(data.contactPhone ?? '');
  // Lo que había al abrir: si se recarga detrás, no cuenta como cambio.
  const [initial] = useState({ text, name, phone });
  const [saving, setSaving] = useState(false);
  // Junto al campo: arriba taparía los botones.
  const [problem, setProblem] = useState('');

  const changed =
    text !== initial.text || name !== initial.name || phone !== initial.phone;
  useEffect(() => onDirty(changed), [changed, onDirty]);
  useEffect(() => () => onDirty(false), [onDirty]);

  const close = (force = false) => {
    if (force) onDirty(false);
    void root.current?.closest('ion-modal')?.dismiss();
  };

  async function save() {
    if (!changed) {
      close();
      return;
    }
    if (field === 'contact' && name.trim() && !phone.trim()) {
      setProblem('Falta el teléfono: sin él no se enseña el contacto.');
      return;
    }
    if (field === 'contact' && phone.trim() && !validPhone(phone)) {
      setProblem('Ese teléfono no parece correcto. Por ejemplo: 600 111 222.');
      return;
    }
    setProblem('');
    setSaving(true);
    try {
      const { data: saved, error } = await savePortal(
        weddingId,
        field === 'contact'
          ? { contactName: name, contactPhone: phone }
          : { [field.key]: text },
      );
      if (error || !saved) {
        setProblem(apiMessage(error, 'No se pudo guardar'));
        return;
      }
      toast.success('Guardado');
      onSaved(saved);
      close(true);
    } catch {
      setProblem('Sin conexión: no se ha guardado. Probad otra vez.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton onClick={() => close()}>Cancelar</IonButton>
          </IonButtons>
          <IonTitle>{title}</IonTitle>
          <IonButtons slot="end">
            <IonButton strong disabled={saving} onClick={() => void save()}>
              {saving ? <IonSpinner name="crescent" /> : 'Guardar'}
            </IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div
          ref={root}
          className="bodas-form"
          style={{ display: 'grid', gap: 14 }}
        >
          {field === 'contact' ? (
            <>
              <Muted>
                Una persona de confianza que no seáis vosotros: ese día no vais
                a mirar el móvil.
              </Muted>
              <IonInput
                className="core-field"
                label="Nombre"
                labelPlacement="stacked"
                fill="outline"
                maxlength={160}
                value={name}
                onIonInput={(e) => setName(e.detail.value ?? '')}
              />
              <IonInput
                className="core-field"
                label="Teléfono"
                labelPlacement="stacked"
                fill="outline"
                type="tel"
                inputmode="tel"
                maxlength={30}
                placeholder="600 111 222"
                value={phone}
                onIonInput={(e) => setPhone(e.detail.value ?? '')}
              />
            </>
          ) : (
            <>
              <Muted>{field.hint}</Muted>
              <IonTextarea
                className="core-field"
                aria-label={title}
                fill="outline"
                autoGrow
                rows={6}
                maxlength={1000}
                placeholder={field.placeholder}
                value={text}
                onIonInput={(e) => setText(e.detail.value ?? '')}
              />
              {text.length > 800 && (
                <Muted>
                  {text.length >= 1000
                    ? 'Habéis llegado al máximo de 1000 letras: revisad que no falte el final.'
                    : `Quedan ${1000 - text.length} letras.`}
                </Muted>
              )}
            </>
          )}
          <div role="alert" className="bodas-problem">
            {problem}
          </div>
        </div>
      </IonContent>
    </>
  );
}
