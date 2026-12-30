import { useState, type ReactNode } from 'react';
import { IonButton, IonIcon, useIonAlert, useIonRouter } from '@ionic/react';
import { documentTextOutline, heart, heartOutline } from 'ionicons/icons';
import { useParams } from 'react-router-dom';
import { apiClient } from '@/api/client';
import { createAgreement } from './agreements';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ux';
import { toast } from '@/lib/toast';
import type { BudgetItem, Quote } from './budget';
import { CompareRead } from './CompareRead';
import { CompareTable } from './CompareTable';
import ExpenseModal from './ExpenseModal';
import { openQuoteFile } from './files';
import { apiMessage, euros } from './format';
import {
  factsOf,
  offerPill,
  optionName,
  optionNote,
  useMoney,
  validText,
  vatText,
  whereUsed,
  type Money,
  type SavedOffer,
} from './money';
import OptionModal from './OptionModal';
import { useReadings } from './quotes-read';
import { Muted, Pill, Screen } from './ui';
import { UploadButton, UploadCard } from './UploadQuotes';
import { useWeddingId } from './use-my-wedding';

/** Un gasto con todas sus opciones: dos DJ, cuatro fincas… */
export default function ExpensePage() {
  const { id } = useParams<{ id: string }>();
  const weddingId = useWeddingId();
  const { data, error, reload } = useMoney(weddingId);
  const [editing, setEditing] = useState<Quote | 'new' | null>(null);
  const [changing, setChanging] = useState(false);
  const [asTable, setAsTable] = useState(
    () => window.matchMedia('(min-width: 900px)').matches,
  );
  const router = useIonRouter();
  const item = data?.budget.items.find((i) => i.id === id);
  const shell = (children: ReactNode) => (
    <Screen
      title={item?.name ?? 'Gasto'}
      back="/tabs/pagos"
      onRefresh={reload}
      wide
      end={
        item?.byCouple ? (
          <IonButton onClick={() => setChanging(true)}>Cambiar</IonButton>
        ) : undefined
      }
    >
      {children}
    </Screen>
  );
  if (!data || !weddingId)
    return shell(
      error ? (
        <ErrorState onRetry={() => void reload()} />
      ) : (
        <SkeletonList rows={5} />
      ),
    );
  if (!item) return shell(<EmptyState title="Este gasto ya no existe" />);

  const toRead = () => router.push(`/tabs/pagos/gasto/${item.id}/leer`);
  const props = { item, money: data, reload, onEdit: setEditing };
  const many = item.quotes.length > 1;
  return shell(
    <>
      {item.notes && <Muted>{item.notes}</Muted>}
      {many && (
        <div className="bodas-chips" role="group" aria-label="Cómo verlas">
          <button
            type="button"
            aria-pressed={!asTable}
            onClick={() => setAsTable(false)}
          >
            Una a una
          </button>
          <button
            type="button"
            aria-pressed={asTable}
            onClick={() => setAsTable(true)}
          >
            Comparar
          </button>
        </div>
      )}
      {data.canRead && <Pending itemId={item.id} />}
      {!item.quotes.length && data.canRead ? (
        <UploadCard
          itemId={item.id}
          onDone={toRead}
          onByHand={() => setEditing('new')}
        />
      ) : !item.quotes.length ? (
        <EmptyState
          title={
            item.isVenue ? 'Aún no hay ninguna finca' : 'Aún no hay opciones'
          }
          description={
            item.isVenue
              ? 'Las que os manden el presupuesto por Unaly se guardan desde su enlace. Las demás, apuntadlas aquí.'
              : 'Añadid cada presupuesto que os den, con su precio y lo que incluye.'
          }
        />
      ) : many && asTable ? (
        item.quotes.some((q) => q.details) ? (
          <CompareRead item={item} money={data} reload={reload} />
        ) : (
          <Compare {...props} />
        )
      ) : (
        <div className="bodas-money-cards">
          {item.quotes.map((q) => (
            <Option key={q.id} {...props} q={q} />
          ))}
        </div>
      )}
      {item.quotes.length > 0 && data.canRead && (
        <UploadButton itemId={item.id} onDone={toRead}>
          Subir otro presupuesto
        </UploadButton>
      )}
      {(item.quotes.length > 0 || !data.canRead) && (
        <IonButton
          expand="block"
          fill={data.canRead ? 'outline' : undefined}
          onClick={() => setEditing('new')}
        >
          {data.canRead
            ? 'Apuntar una opción a mano'
            : item.isVenue
              ? 'Añadir otra finca'
              : 'Añadir otra opción'}
        </IonButton>
      )}
      <OptionModal
        item={item}
        others={data.budget.items.filter((i) => i.id !== item.id)}
        option={editing}
        onClose={() => setEditing(null)}
        onSaved={() => void reload()}
      />
      <ExpenseModal
        weddingId={weddingId}
        item={changing ? item : null}
        onClose={() => setChanging(false)}
        onSaved={() => void reload()}
        onRemoved={() => router.push('/tabs/pagos?ver=gastos', 'back', 'pop')}
      />
    </>,
  );
}

/** Subidos y sin guardar todavía. */
function Pending({ itemId }: { itemId: string }) {
  const { data } = useReadings(itemId);
  if (!data?.length) return null;
  const ready = data.filter((r) => r.status === 'READ').length;
  return (
    <section className="bodas-card bodas-reading">
      <strong>
        {ready
          ? `${ready} ${ready === 1 ? 'presupuesto' : 'presupuestos'} por revisar`
          : data.some((r) => r.status !== 'FAILED')
            ? 'Leyendo lo que habéis subido'
            : 'Hay algo que no hemos podido leer'}
      </strong>
      <IonButton size="small" routerLink={`/tabs/pagos/gasto/${itemId}/leer`}>
        {ready ? 'Revisar' : 'Ver'}
      </IonButton>
    </section>
  );
}

interface OptionProps {
  item: BudgetItem;
  money: Money;
  reload: () => Promise<void>;
  onEdit: (q: Quote) => void;
}

const offerOf = (money: Money, q: Quote) =>
  money.offers.find((o) => o.quoteId === q.id);

function State({
  item,
  q,
  offer,
}: {
  item: BudgetItem;
  q: Quote;
  offer?: SavedOffer;
}) {
  if (offer) {
    const pill = offerPill(offer);
    return <Pill tone={pill.tone}>{pill.label}</Pill>;
  }
  if (item.acceptedQuoteId === q.id)
    return <Pill tone="green">Contratada</Pill>;
  if (item.isVenue) return <Pill>Apuntada</Pill>;
  return null;
}

const perGuest = (o: SavedOffer | undefined) =>
  o && o.guests > 0
    ? `${euros(Math.round(o.totalCents / o.guests))} por invitado`
    : '';

const coveredNames = (money: Money, q: Quote) =>
  money.budget.items
    .filter((i) => q.covers.includes(i.id))
    .map((i) => i.name)
    .join(', ');

function Option({
  item,
  money,
  reload,
  onEdit,
  q,
}: OptionProps & { q: Quote }) {
  const offer = offerOf(money, q);
  const covers = coveredNames(money, q);
  const facts = [
    ...factsOf(q),
    ...(covers ? [['Ya trae', covers]] : []),
    ...(q.validUntil ? [['Válido hasta', validText(q.validUntil)]] : []),
  ];
  return (
    <section className="bodas-card">
      <div className="bodas-gift-head">
        <strong>{optionName(q)}</strong>
        <State item={item} q={q} offer={offer} />
      </div>
      {optionNote(q) && <Muted>{optionNote(q)}</Muted>}
      <div className="bodas-money-price">
        <span className="bodas-big">{euros(q.totalCents)}</span>
        <Muted>{perGuest(offer) || vatText(q)}</Muted>
      </div>
      {facts.length > 0 && (
        <dl className="bodas-money-facts">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      <Votes q={q} />
      <Muted>{whereUsed(q.id, money.versions)}</Muted>
      <Actions
        item={item}
        money={money}
        reload={reload}
        onEdit={onEdit}
        q={q}
      />
    </section>
  );
}

function Compare(props: OptionProps) {
  const { item, money } = props;
  const facts = item.quotes.map(factsOf);
  const labels = [...new Set(facts.flatMap((f) => [...f.keys()]))];
  const some = (cells: (string | undefined)[]) => cells.some(Boolean);
  const covers = item.quotes.map((q) => coveredNames(money, q));
  return (
    <CompareTable
      label={`Opciones de ${item.name}`}
      columns={item.quotes.map((q) => ({
        id: q.id,
        head: (
          <>
            {optionName(q)}
            <span className="bodas-big">{euros(q.totalCents)}</span>
            <Muted>{perGuest(offerOf(money, q))}</Muted>
            <State item={item} q={q} offer={offerOf(money, q)} />
          </>
        ),
        foot: <Actions {...props} q={q} />,
      }))}
      rows={[
        ...labels.map((label) => ({
          label,
          cells: facts.map((f) => f.get(label) ?? '—'),
        })),
        ...(some(covers)
          ? [{ label: 'Ya trae', cells: covers.map((c) => c || '—') }]
          : []),
        { label: 'IVA', cells: item.quotes.map(vatText) },
        ...(some(item.quotes.map((q) => q.validUntil ?? undefined))
          ? [
              {
                label: 'Válido hasta',
                cells: item.quotes.map((q) => validText(q.validUntil)),
              },
            ]
          : []),
        ...(item.isVenue
          ? [
              {
                label: 'Llegó',
                cells: item.quotes.map((q) =>
                  q.fromVenue
                    ? 'Desde Unaly'
                    : q.byCouple
                      ? 'Lo apuntasteis vosotros'
                      : 'De vuestra organización',
                ),
              },
            ]
          : []),
      ]}
    />
  );
}

function Votes({ q }: { q: Quote }) {
  if (!q.votes.length) return null;
  return (
    <div className="bodas-money-votes">
      {q.votes.map((v) => (
        <div key={v.userId}>
          <strong>♥ {v.name}</strong>
          {v.comment && `: «${v.comment}»`}
        </div>
      ))}
    </div>
  );
}

function Actions({
  item,
  money,
  reload,
  onEdit,
  q,
}: OptionProps & { q: Quote }) {
  const [busy, setBusy] = useState(false);
  const [alert] = useIonAlert();
  const offer = offerOf(money, q);
  const mine = item.myVoteQuoteId === q.id;
  const name = optionName(q);
  const weddingId = useWeddingId();
  const router = useIonRouter();

  /** Si ya hay uno de esta opción, es ese. */
  async function agree() {
    if (!weddingId) return;
    setBusy(true);
    const { data, error } = await createAgreement(weddingId, {
      quoteId: q.id,
    }).catch(() => ({ data: undefined, error: {} }));
    setBusy(false);
    if (data) router.push(`/tabs/pagos/acuerdos/${data.id}`);
    else toast.warning(apiMessage(error, 'No se pudo abrir el acuerdo'));
  }

  async function vote(on: boolean, comment?: string) {
    const path = { params: { path: { quoteId: q.id } } };
    setBusy(true);
    const { error } = on
      ? await apiClient.PUT('/wedding-quotes/{quoteId}/vote', {
          ...path,
          body: { comment: comment?.trim() || null },
        })
      : await apiClient.DELETE('/wedding-quotes/{quoteId}/vote', path);
    setBusy(false);
    if (error)
      return void toast.warning(
        apiMessage(error, 'No se pudo guardar el voto'),
      );
    if (on) toast.success('Voto guardado');
    await reload();
  }

  const askComment = () =>
    void alert({
      header: `Votar ${name}`,
      message: '¿Queréis dejar un comentario para la organización? (opcional)',
      inputs: [
        { name: 'comment', type: 'textarea', placeholder: 'Nos gusta porque…' },
      ],
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Votar',
          handler: (v: { comment?: string }) => void vote(true, v.comment),
        },
      ],
    });

  return (
    <div className="bodas-actions">
      {offer && (
        <IonButton
          size="small"
          routerLink={`/tabs/pagos/finca/${q.id}`}
          aria-label={`Ver el presupuesto de ${name}`}
        >
          {offer.state === 'ACCEPTED' || offer.state === 'DECLINED'
            ? 'Ver'
            : 'Ver y contestar'}
        </IonButton>
      )}
      {item.canVote && q.status !== 'REJECTED' && !q.byCouple && (
        <IonButton
          size="small"
          fill={mine ? 'solid' : 'outline'}
          disabled={busy}
          aria-label={mine ? `Quitar el voto a ${name}` : `Votar ${name}`}
          onClick={() => (mine ? void vote(false) : askComment())}
        >
          <IonIcon slot="start" icon={mine ? heart : heartOutline} />
          {mine ? 'Vuestro voto' : 'Votar'}
        </IonButton>
      )}
      {q.byCouple && (
        <IonButton
          size="small"
          fill={offer ? 'clear' : 'outline'}
          aria-label={`Cambiar ${name}`}
          onClick={() => onEdit(q)}
        >
          {offer ? 'Qué trae ya' : 'Cambiar'}
        </IonButton>
      )}
      <IonButton
        size="small"
        fill="clear"
        disabled={busy}
        aria-label={`Lo acordado con ${name}`}
        onClick={() => void agree()}
      >
        Lo acordado
      </IonButton>
      {q.file && (
        <IonButton
          size="small"
          fill="clear"
          aria-label={`Abrir el archivo de ${name}`}
          onClick={() => void openQuoteFile(q.id)}
        >
          <IonIcon slot="start" icon={documentTextOutline} />
          Archivo
        </IonButton>
      )}
    </div>
  );
}
