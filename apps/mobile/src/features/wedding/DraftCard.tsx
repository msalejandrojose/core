import { useState, type ReactNode } from 'react';
import { IonButton, IonTextarea } from '@ionic/react';
import type { components } from '@core/api-client';
import { apiClient } from '@/api/client';
import { toast } from '@/lib/toast';
import { APPOINTMENT_NAME, peopleText, slotText } from './appointments';
import { apiMessage, dateTime } from './format';

export type Draft = components['schemas']['AssistantDraftDto'];

/** Lo que propone el agente: nada se hace hasta que pulsáis el botón. */
export function DraftCard({
  d,
  onChange,
}: {
  d: Draft;
  onChange: (d: Draft) => void;
}) {
  return d.appointment ? (
    <AppointmentCard d={d} a={d.appointment} onChange={onChange} />
  ) : (
    <TextCard d={d} onChange={onChange} />
  );
}

/** Se elige una de las horas y, mientras no la confirmen, se puede cambiar. */
function AppointmentCard({
  d,
  a,
  onChange,
}: {
  d: Draft;
  a: NonNullable<Draft['appointment']>;
  onChange: (d: Draft) => void;
}) {
  const [picked, setPicked] = useState(a.startsAt ?? a.options[0]);
  const [changing, setChanging] = useState(false);
  const [busy, setBusy] = useState(false);
  const asked = d.status === 'DONE' && a.status;

  async function send(action: 'confirm' | 'discard') {
    setBusy(true);
    const params = { path: { id: d.id } };
    const res =
      action === 'confirm'
        ? await apiClient.POST('/wedding-assistant/drafts/{id}/confirm', {
            params,
            body: { startsAt: picked },
          })
        : await apiClient.POST('/wedding-assistant/drafts/{id}/discard', {
            params,
          });
    setBusy(false);
    if (res.error || !res.data) {
      toast.warning(apiMessage(res.error, 'No se ha podido completar'));
      return;
    }
    setChanging(false);
    onChange(res.data);
  }

  if (d.status === 'DISCARDED')
    return (
      <Shell title={APPOINTMENT_NAME[a.kind]}>
        <Note>Descartada</Note>
      </Shell>
    );

  if (asked && !changing) {
    const [title, text] = {
      REQUESTED: ['Cita pedida', `${a.placeName} la confirma y os avisamos.`],
      CONFIRMED: ['Cita confirmada', a.placeName],
      DECLINED: [
        'Esa hora no puede ser',
        `${a.placeName} no puede. Pedid otros huecos.`,
      ],
      CANCELLED: ['Cita cancelada', a.placeName],
    }[a.status!];
    const good = a.status === 'REQUESTED' || a.status === 'CONFIRMED';
    return (
      <div
        role="status"
        className="bodas-card"
        style={{
          display: 'grid',
          gap: 6,
          ...(good ? { background: 'var(--bodas-green-soft)' } : {}),
        }}
      >
        <strong style={{ fontSize: 'var(--fs-lg)' }}>{title}</strong>
        {a.startsAt && <div>{slotText(a.startsAt)}</div>}
        <div>{text}</div>
        {a.status === 'REQUESTED' && a.options.length > 1 && (
          <IonButton
            fill="clear"
            style={{ justifySelf: 'start', margin: 0, '--padding-start': 0 }}
            onClick={() => setChanging(true)}
          >
            Cambiar la hora
          </IonButton>
        )}
      </div>
    );
  }

  return (
    <Shell title={APPOINTMENT_NAME[a.kind]}>
      <Note>
        {[a.placeName, peopleText(a.people)].filter(Boolean).join(' · ')}
      </Note>
      <div role="group" aria-label="Hora" style={{ display: 'grid', gap: 8 }}>
        {a.options.map((o) => {
          const on = o === picked;
          return (
            <button
              key={o}
              type="button"
              aria-pressed={on}
              onClick={() => setPicked(o)}
              style={{
                font: 'inherit',
                fontSize: 'var(--fs-md)',
                fontWeight: on ? 800 : 600,
                textAlign: 'left',
                minHeight: 48,
                padding: '0 14px',
                borderRadius: 12,
                color: 'inherit',
                cursor: 'pointer',
                border: on
                  ? '2px solid var(--ion-color-primary)'
                  : '1px solid var(--core-border)',
                background: on ? 'var(--bodas-plum-soft)' : 'transparent',
              }}
            >
              {slotText(o)}
            </button>
          );
        })}
      </div>
      <IonButton
        expand="block"
        disabled={busy || (changing && picked === a.startsAt)}
        onClick={() => void send('confirm')}
      >
        {changing ? 'Cambiar a esta hora' : 'Pedir esta cita'}
      </IonButton>
      <IonButton
        size="small"
        fill="clear"
        color="medium"
        disabled={busy}
        onClick={() => (changing ? setChanging(false) : void send('discard'))}
      >
        {changing ? 'Dejarla como estaba' : 'Descartar'}
      </IonButton>
    </Shell>
  );
}

function Shell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="bodas-card" style={{ display: 'grid', gap: 10 }}>
      <strong style={{ fontSize: 'var(--fs-lg)' }}>{title}</strong>
      {children}
    </div>
  );
}

const Note = ({ children }: { children: ReactNode }) => (
  <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--core-muted)' }}>
    {children}
  </div>
);

function TextCard({ d, onChange }: { d: Draft; onChange: (d: Draft) => void }) {
  const isMsg = d.kind === 'MESSAGE';
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState((isMsg ? d.body : d.title) ?? '');
  const [busy, setBusy] = useState(false);

  async function act(action: 'confirm' | 'discard') {
    setBusy(true);
    const res =
      action === 'confirm'
        ? await apiClient.POST('/wedding-assistant/drafts/{id}/confirm', {
            params: { path: { id: d.id } },
            body: editing ? (isMsg ? { body: value } : { title: value }) : {},
          })
        : await apiClient.POST('/wedding-assistant/drafts/{id}/discard', {
            params: { path: { id: d.id } },
          });
    setBusy(false);
    if (res.error || !res.data) {
      toast.warning(apiMessage(res.error, 'No se ha podido completar'));
      return;
    }
    onChange(res.data);
    if (res.data.status === 'DONE')
      toast.success(isMsg ? 'Mensaje enviado' : 'Recordatorio guardado');
  }

  return (
    <div
      className="bodas-card"
      style={{
        display: 'grid',
        gap: 10,
        borderColor: 'var(--bodas-plum-soft)',
      }}
    >
      <div
        style={{
          fontSize: 'var(--fs-xs)',
          fontWeight: 800,
          letterSpacing: '.06em',
          textTransform: 'uppercase',
          color: 'var(--ion-color-primary)',
        }}
      >
        {isMsg ? 'Mensaje para revisar' : 'Recordatorio para revisar'}
      </div>
      <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--core-muted)' }}>
        {isMsg
          ? `Para: ${d.to ?? 'Organización'}`
          : `${d.dueAt ? dateTime(d.dueAt) : ''}${d.weddingTitle ? ` · ${d.weddingTitle}` : ''}`}
      </div>
      {editing ? (
        <IonTextarea
          aria-label={isMsg ? 'Mensaje' : 'Recordatorio'}
          autoGrow
          value={value}
          onIonInput={(e) => setValue(e.detail.value ?? '')}
          style={{
            background: 'var(--core-surface-inset)',
            borderRadius: 12,
            padding: '0 10px',
          }}
        />
      ) : (
        <div style={{ fontSize: 'var(--fs-md)', whiteSpace: 'pre-wrap' }}>
          {isMsg ? d.body : d.title}
        </div>
      )}
      {d.status === 'PENDING' ? (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <IonButton
            size="small"
            disabled={busy || !value.trim()}
            onClick={() => void act('confirm')}
          >
            {isMsg ? 'Enviar' : 'Guardar'}
          </IonButton>
          {!editing && (
            <IonButton
              size="small"
              fill="outline"
              onClick={() => setEditing(true)}
            >
              Editar
            </IonButton>
          )}
          <IonButton
            size="small"
            fill="clear"
            color="medium"
            disabled={busy}
            onClick={() => void act('discard')}
          >
            Descartar
          </IonButton>
        </div>
      ) : (
        <div
          style={{
            fontSize: 'var(--fs-sm)',
            fontWeight: 700,
            color:
              d.status === 'DONE' ? 'var(--bodas-green)' : 'var(--core-muted)',
          }}
        >
          {d.status === 'DONE'
            ? isMsg
              ? 'Enviado'
              : 'Guardado'
            : 'Descartado'}
        </div>
      )}
    </div>
  );
}
