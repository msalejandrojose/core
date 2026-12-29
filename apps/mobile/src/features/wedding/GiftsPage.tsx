import { useEffect, useState, type ReactNode } from 'react';
import {
  IonButton,
  IonIcon,
  IonInput,
  IonItem,
  IonLabel,
  IonList,
  IonSegment,
  IonSegmentButton,
  IonTextarea,
  useIonActionSheet,
  useIonAlert,
  useIonViewWillEnter,
} from '@ionic/react';
import { openOutline } from 'ionicons/icons';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ux';
import { toast } from '@/lib/toast';
import { apiMessage, dateTime, euros } from './format';
import GiftModal from './GiftModal';
import {
  giftNote,
  markContribution,
  METHOD_LABEL,
  pendingOf,
  removeContribution,
  saveGiftList,
  useGifts,
  type Contribution,
  type Gift,
  type GiftList,
  type GiftListPatch,
} from './gifts';
import { Muted, Pill, Progress, Screen, SectionTitle, Switch } from './ui';
import { useMyWedding } from './use-my-wedding';

type Tab = 'received' | 'list' | 'account';

interface TabProps {
  weddingId: string;
  data: GiftList;
  setData: (l: GiftList) => void;
}

const open = (url: string) => void window.open(url, '_blank');

/** La lista de regalos: lo que ha llegado, qué piden y a qué cuenta. */
export default function GiftsPage() {
  const wedding = useMyWedding();
  const weddingId = wedding.status === 'ok' ? wedding.wedding.id : undefined;
  const { data, setData, error, reload } = useGifts(weddingId);
  const [picked, setTab] = useState<Tab>();
  // Al entrar, lo que toca: hasta que la lista se ve no puede llegar nada.
  const tab =
    picked ??
    (data?.missing === 'ACCOUNT'
      ? 'account'
      : data?.missing === 'GIFTS'
        ? 'list'
        : 'received');

  useIonViewWillEnter(() => {
    if (weddingId) void reload();
  });

  const shell = (children: ReactNode) => (
    <Screen
      title="Lista de regalos"
      back="/tabs/home"
      onRefresh={reload}
      end={
        data && !data.missing ? (
          <IonButton
            href={data.previewUrl}
            target="_blank"
            rel="noreferrer"
            aria-label="Ver la lista como un invitado"
          >
            <IonIcon slot="icon-only" icon={openOutline} aria-hidden="true" />
          </IonButton>
        ) : undefined
      }
    >
      {children}
    </Screen>
  );
  if (wedding.status === 'none')
    return shell(<EmptyState title="No tenéis una boda enlazada" />);
  if (error && !data)
    return shell(<ErrorState onRetry={() => void reload()} />);
  if (!data || !weddingId) return shell(<SkeletonList rows={6} />);

  const props: TabProps = { weddingId, data, setData };
  const pending = pendingOf(data).length;
  return shell(
    <>
      <Status data={data} onTab={setTab} />
      <IonSegment
        value={tab}
        onIonChange={(e) => setTab(e.detail.value as Tab)}
      >
        <IonSegmentButton value="received">
          <IonLabel>Recibidos{pending ? ` (${pending})` : ''}</IonLabel>
        </IonSegmentButton>
        <IonSegmentButton value="list">
          <IonLabel>La lista</IonLabel>
        </IonSegmentButton>
        <IonSegmentButton value="account">
          <IonLabel>Vuestra cuenta</IonLabel>
        </IonSegmentButton>
      </IonSegment>
      {tab === 'received' && <Received {...props} />}
      {tab === 'list' && <Items {...props} />}
      {tab === 'account' && <Account {...props} />}
    </>,
  );
}

/** Si la ven los invitados y, si no, qué falta. */
function Status({ data, onTab }: { data: GiftList; onTab: (t: Tab) => void }) {
  if (data.isVisible)
    return (
      <div className="bodas-site__status">
        <Pill tone="green">La ven vuestros invitados</Pill>
      </div>
    );
  return (
    <div className="bodas-site__status">
      <Pill tone="amber">Aún no se ve</Pill>
      {data.missing === 'GIFTS' ? (
        <Muted>Falta añadir algún regalo.</Muted>
      ) : data.missing === 'ACCOUNT' ? (
        <IonButton size="small" fill="clear" onClick={() => onTab('account')}>
          Falta poner vuestra cuenta
        </IonButton>
      ) : (
        <IonButton size="small" fill="clear" routerLink="/tabs/home/web">
          Falta publicar vuestra web
        </IonButton>
      )}
    </div>
  );
}

// ── Recibidos ────────────────────────────────────────────────────────────

function Received({ weddingId, data, setData }: TabProps) {
  const [busy, setBusy] = useState<string>();
  const [sheet] = useIonActionSheet();
  const [alert] = useIonAlert();
  const pending = pendingOf(data);
  const got = data.contributions.filter((c) => !c.pending);

  async function run(
    c: Contribution,
    send: () => Promise<{ data?: GiftList; error?: unknown }>,
    text?: string,
  ) {
    setBusy(c.id);
    try {
      const { data: next, error } = await send();
      if (next) {
        setData(next);
        if (text) toast.success(text);
      } else toast.warning(apiMessage(error, 'No se pudo guardar'));
    } catch {
      toast.warning('Sin conexión: no se ha guardado');
    } finally {
      setBusy(undefined);
    }
  }
  const mark = (
    c: Contribution,
    body: Parameters<typeof markContribution>[2],
    text?: string,
  ) => run(c, () => markContribution(weddingId, c.id, body), text);

  const missing = (c: Contribution) => {
    const { askUrl } = c;
    if (askUrl) open(askUrl);
    else
      toast.warning(
        `No tenemos el teléfono de ${c.fromName}: escribidle vosotros`,
      );
    void mark(c, { asked: true });
  };
  const thank = (c: Contribution) => {
    if (c.thankUrl) open(c.thankUrl);
    void mark(
      c,
      { thanked: true },
      c.thankUrl ? undefined : 'Apuntado como agradecido',
    );
  };
  const askRemove = (c: Contribution) =>
    void alert({
      header: `¿Quitar el regalo de ${c.fromName}?`,
      message: !c.giftId
        ? 'Lo apuntasteis vosotros.'
        : c.amountCents === null
          ? 'El regalo volverá a estar libre para los demás.'
          : 'Dejará de contar en la lista. Si el dinero os llegó, sigue en vuestra cuenta.',
      buttons: [
        { text: 'Dejarlo', role: 'cancel' },
        {
          text: 'Quitarlo',
          role: 'destructive',
          handler: () =>
            void run(c, () => removeContribution(weddingId, c.id), 'Quitado'),
        },
      ],
    });
  const more = (c: Contribution) =>
    void sheet({
      header: c.fromName,
      buttons: [
        ...(c.thanked
          ? [
              {
                text: 'Aún no le hemos dado las gracias',
                handler: () => void mark(c, { thanked: false }),
              },
            ]
          : []),
        ...(c.amountCents === null || !c.giftId
          ? []
          : [
              {
                text: 'Aún no ha llegado',
                handler: () => void mark(c, { received: false }),
              },
            ]),
        { text: 'Quitarlo', role: 'destructive' as const },
        { text: 'Cancelar', role: 'cancel' as const },
      ],
      // Con el menú ya cerrado: si se solapan, Ionic deja la pantalla oculta
      // para los lectores de pantalla.
      onDidDismiss: (e) => {
        if (e.detail.role === 'destructive') askRemove(c);
      },
    });

  if (!data.contributions.length)
    return (
      <EmptyState
        title="Aún no ha llegado ninguno"
        description="Cuando un invitado os regale algo, os avisaremos y saldrá aquí."
      />
    );
  return (
    <>
      <div className="bodas-card bodas-gift-totals">
        <div>
          <strong>{euros(data.receivedCents)}</strong>
          <Muted>ya lo tenéis</Muted>
        </div>
        <div>
          <strong data-pending>{euros(data.pendingCents)}</strong>
          <Muted>por comprobar</Muted>
        </div>
      </div>

      {pending.length > 0 && (
        <>
          <SectionTitle>¿Os ha llegado?</SectionTitle>
          <p style={{ margin: '0 4px', fontSize: 'var(--fs-md)' }}>
            Miradlo en vuestro banco. Al confirmarlo, lo verán en la web.
          </p>
          {pending.map((c) => (
            <article
              key={c.id}
              className="bodas-card"
              style={{ display: 'grid', gap: 10 }}
            >
              <div className="bodas-gift-head">
                <strong>{c.fromName}</strong>
                <strong>{euros(c.amountCents)}</strong>
              </div>
              <Muted>
                {c.giftName} · {c.method && METHOD_LABEL[c.method]},{' '}
                {dateTime(c.createdAt)}
              </Muted>
              {c.message && <Message text={c.message} />}
              {c.asked && (
                <div className="bodas-gift-asked">
                  Ya habéis preguntado. Sigue por comprobar.{' '}
                  <IonButton
                    size="small"
                    fill="clear"
                    color="danger"
                    disabled={busy === c.id}
                    onClick={() => askRemove(c)}
                  >
                    Quitarlo
                  </IonButton>
                </div>
              )}
              <div className="bodas-gift-buttons">
                <IonButton
                  disabled={busy === c.id}
                  aria-label={`Ha llegado lo de ${c.fromName}`}
                  onClick={() => void mark(c, { received: true }, 'Confirmado')}
                >
                  Ha llegado
                </IonButton>
                <IonButton
                  fill="outline"
                  disabled={busy === c.id}
                  aria-label={`No veo lo de ${c.fromName}`}
                  onClick={() => missing(c)}
                >
                  No lo veo
                </IonButton>
              </div>
            </article>
          ))}
        </>
      )}

      {got.length > 0 && (
        <>
          <SectionTitle>Recibidos</SectionTitle>
          <div className="bodas-card bodas-gift-rows">
            {got.map((c) => (
              <div key={c.id}>
                <button
                  type="button"
                  aria-label={`Más opciones de ${c.fromName}`}
                  disabled={busy === c.id}
                  onClick={() => more(c)}
                >
                  <strong>{c.fromName}</strong>
                  <Muted>
                    {[
                      c.amountCents !== null && euros(c.amountCents),
                      c.giftName,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Muted>
                </button>
                {c.thanked ? (
                  <Pill tone="green">Agradecido</Pill>
                ) : (
                  <IonButton
                    size="small"
                    fill="outline"
                    disabled={busy === c.id}
                    aria-label={`Dar las gracias a ${c.fromName}`}
                    onClick={() => thank(c)}
                  >
                    Dar las gracias
                  </IonButton>
                )}
                {c.message && <Message text={c.message} />}
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}

const Message = ({ text }: { text: string }) => (
  <p className="bodas-gift-message">«{text}»</p>
);

// ── La lista ─────────────────────────────────────────────────────────────

function Items({ weddingId, data, setData }: TabProps) {
  const [editing, setEditing] = useState<Gift | 'new' | null>(null);
  return (
    <>
      {data.gifts.length ? (
        <>
          <IonButton expand="block" onClick={() => setEditing('new')}>
            Añadir un regalo
          </IonButton>
          <IonList inset style={{ margin: 0 }}>
            {data.gifts.map((g) => (
              <IonItem
                key={g.id}
                button
                detail
                lines="inset"
                onClick={() => setEditing(g)}
              >
                <IonLabel className="ion-text-wrap">
                  <div style={{ fontWeight: 700 }}>{g.name}</div>
                  <Muted>{giftNote(g)}</Muted>
                  {g.kind === 'MONEY' && g.priceCents !== null && (
                    <div style={{ marginTop: 8 }}>
                      <Progress
                        value={g.raisedCents / g.priceCents}
                        label={g.name}
                      />
                    </div>
                  )}
                </IonLabel>
              </IonItem>
            ))}
          </IonList>
          <Muted>El primero sale en grande.</Muted>
        </>
      ) : (
        <EmptyState
          title="Empezad vuestra lista"
          description="La luna de miel, algo para la casa o lo que cada uno quiera poner. Solo la ven vuestros invitados."
          actionLabel="Añadir un regalo"
          onAction={() => setEditing('new')}
        />
      )}
      <Fields
        weddingId={weddingId}
        setData={setData}
        values={{ intro: data.intro ?? '' }}
      >
        {(v, set) => (
          <IonTextarea
            className="core-field"
            label="Lo que leen antes de la lista"
            labelPlacement="stacked"
            fill="outline"
            autoGrow
            autocapitalize="sentences"
            rows={3}
            maxlength={1000}
            placeholder="Que vengáis ya es el regalo. Si aun así queréis tener un detalle, esto es lo que más ilusión nos hace."
            value={v.intro}
            onIonInput={(e) => set({ intro: e.detail.value ?? '' })}
          />
        )}
      </Fields>
      <GiftModal
        gift={editing}
        isFirst={editing !== 'new' && editing?.id === data.gifts[0]?.id}
        weddingId={weddingId}
        onClose={() => setEditing(null)}
        onSaved={setData}
      />
    </>
  );
}

// ── La cuenta ────────────────────────────────────────────────────────────

function Account({ weddingId, data, setData }: TabProps) {
  async function show(showProgress: boolean) {
    setData({ ...data, showProgress });
    try {
      const res = await saveGiftList(weddingId, { showProgress });
      if (res.data) return setData(res.data);
      toast.warning(apiMessage(res.error, 'No se pudo guardar'));
    } catch {
      toast.warning('Sin conexión: no se ha guardado');
    }
    setData(data);
  }
  return (
    <>
      <p style={{ margin: '4px 4px 0', fontSize: 'var(--fs-md)' }}>
        El dinero va de su banco al vuestro. Unaly no lo toca ni cobra comisión.
      </p>
      <Fields
        weddingId={weddingId}
        setData={setData}
        values={{
          accountHolder: data.accountHolder ?? '',
          iban: data.iban ?? '',
          acceptsBizum: data.acceptsBizum,
          bizumPhone: data.bizumPhone ?? '',
        }}
      >
        {(v, set) => (
          <>
            <IonInput
              className="core-field"
              label="A nombre de"
              labelPlacement="stacked"
              fill="outline"
              autocapitalize="words"
              maxlength={160}
              value={v.accountHolder}
              onIonInput={(e) => set({ accountHolder: e.detail.value ?? '' })}
            />
            <IonInput
              className="core-field"
              label="Cuenta (IBAN)"
              labelPlacement="stacked"
              fill="outline"
              autocapitalize="characters"
              autocorrect="off"
              maxlength={42}
              placeholder="ES00 0000 0000 0000 0000 0000"
              value={v.iban}
              onIonInput={(e) => set({ iban: e.detail.value ?? '' })}
            />
            <div className="bodas-gift-bizum">
              <Switch
                title="Aceptar también Bizum"
                note="Solo podéis recibir 60 al mes y 2.000 € al día. Para importes grandes, mejor transferencia."
                checked={v.acceptsBizum}
                disabled={false}
                onChange={(acceptsBizum) => set({ acceptsBizum })}
              />
            </div>
            {v.acceptsBizum && (
              <IonInput
                className="core-field"
                label="Teléfono del Bizum"
                labelPlacement="stacked"
                fill="outline"
                type="tel"
                inputmode="tel"
                maxlength={30}
                placeholder="600 111 222"
                value={v.bizumPhone}
                onIonInput={(e) => set({ bizumPhone: e.detail.value ?? '' })}
              />
            )}
          </>
        )}
      </Fields>
      <IonList inset style={{ margin: 0 }}>
        <Switch
          title="Enseñar cuánto falta"
          note="Ven el total de cada regalo, nunca quién ha puesto qué"
          checked={data.showProgress}
          disabled={false}
          onChange={(v) => void show(v)}
        />
      </IonList>
      <Muted>
        La cuenta y la lista solo las ve quien entra en la web con su
        invitación. Vuestra organizadora y la finca no ven quién regala ni
        cuánto. Mientras haya lista, en la web sale en lugar del texto de
        «Regalo».
      </Muted>
    </>
  );
}

/** Campos que se guardan juntos: el botón sale al cambiar algo. */
function Fields<T extends GiftListPatch>({
  weddingId,
  values,
  setData,
  children,
}: {
  weddingId: string;
  values: T;
  setData: (l: GiftList) => void;
  children: (values: T, set: (patch: Partial<T>) => void) => ReactNode;
}) {
  const [draft, setDraft] = useState(values);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const was = JSON.stringify(values);
  // Guardado, o cambiado desde el otro móvil: lo último.
  useEffect(() => setDraft(JSON.parse(was) as T), [was]);
  const changed = JSON.stringify(draft) !== was;

  async function save() {
    setSaving(true);
    setProblem('');
    try {
      const { data, error } = await saveGiftList(weddingId, draft);
      if (!data) return setProblem(apiMessage(error, 'No se pudo guardar'));
      setData(data);
      // Con espacios de más vuelve igual que estaba: hay que quitarlos.
      setDraft(
        (d) =>
          Object.fromEntries(
            Object.keys(d).map((k) => [k, data[k as keyof GiftList] ?? '']),
          ) as T,
      );
      toast.success('Guardado');
    } catch {
      setProblem('Sin conexión: no se ha guardado. Probad otra vez.');
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="bodas-card bodas-form" style={{ display: 'grid', gap: 14 }}>
      {children(draft, (patch) => {
        setProblem('');
        setDraft((d) => ({ ...d, ...patch }));
      })}
      <div role="alert" className="bodas-problem">
        {problem}
      </div>
      {changed && (
        <IonButton disabled={saving} onClick={() => void save()}>
          Guardar
        </IonButton>
      )}
    </div>
  );
}
