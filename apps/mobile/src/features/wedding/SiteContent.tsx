import { useState } from 'react';
import {
  IonButton,
  IonInput,
  IonItem,
  IonLabel,
  IonList,
  useIonAlert,
  useIonViewWillEnter,
} from '@ionic/react';
import { toast } from '@/lib/toast';
import { apiMessage, parseDay } from './format';
import { menuNote, tablesNote, type Portal } from './portal';
import {
  choiceFilters,
  filterChoices,
  removeAccount,
  useChoices,
  type ChoiceFilter,
  type Site,
} from './site';
import { SitePhotos } from './SitePhotos';
import type { SiteTabProps } from './SitePage';
import { Muted, SectionTitle, Switch } from './ui';

const SHOWN = 20;

const dayName = (value: string) =>
  parseDay(value).toLocaleDateString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

/** Qué enseña la web y qué ve cada invitado. */
export default function SiteContent({
  weddingId,
  site,
  setSite,
  change,
  portal,
  changePortal,
}: SiteTabProps & {
  portal: Portal;
  changePortal: (body: { showMenu?: boolean; showTables?: boolean }) => void;
}) {
  const [alert] = useIonAlert();
  const moments = portal.moments.filter((m) => m.visible).length;
  const dishes = portal.menus - portal.menusWithoutDishes;
  const texts = [
    portal.dressCode && 'cómo vestir',
    portal.transport && 'autobús',
    portal.lodging && 'dónde dormir',
    portal.other && 'otras cosas',
  ].filter((t): t is string => !!t);

  const writeVenue = () =>
    void alert({
      header: 'Qué contáis de la finca',
      inputs: [
        {
          name: 'text',
          type: 'textarea',
          value: site.venueText ?? '',
          placeholder:
            'La ceremonia es en el jardín. Si llueve, pasamos al salón.',
          attributes: {
            maxlength: 1000,
            rows: 6,
            'aria-label': 'Qué contáis de la finca',
          },
        },
      ],
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Guardar',
          handler: (v: { text: string }) =>
            void change({ venueText: v.text }).then(
              (ok) => ok && toast.success('Guardado'),
            ),
        },
      ],
    });

  return (
    <>
      <p style={{ margin: '4px 4px 0', fontSize: 'var(--fs-md)' }}>
        Se rellena con lo que ya tenéis en Unaly. Encended lo que queráis
        enseñar.
      </p>
      <IonList inset style={{ margin: 0 }}>
        <Switch
          title="El día, hora a hora"
          note={
            moments
              ? `${plural(moments, 'momento', 'momentos')} de vuestro horario del día`
              : 'Elegid antes qué momentos ven, en «Programa y textos»'
          }
          checked={site.showSchedule}
          disabled={!site.canEdit}
          onChange={(showSchedule) => void change({ showSchedule })}
        />
        <Switch
          title="La finca"
          note={
            portal.address
              ? 'Con la dirección, el mapa y lo que contéis'
              : 'Falta la dirección: pedidla a la organización'
          }
          checked={site.showVenue}
          disabled={!site.canEdit}
          onChange={(showVenue) => void change({ showVenue })}
        />
        <Switch
          title="El menú"
          note={
            dishes
              ? 'Solo los platos: ni alergias, ni nombres, ni precios'
              : 'Aún no hay platos'
          }
          checked={site.showDishes}
          disabled={!site.canEdit}
          onChange={(showDishes) => void change({ showDishes })}
        />
        <Switch
          title="Vuestras fotos"
          note={
            site.photos.length
              ? plural(site.photos.length, 'foto', 'fotos')
              : 'Añadidlas aquí abajo'
          }
          checked={site.showPhotos}
          disabled={!site.canEdit}
          onChange={(showPhotos) => void change({ showPhotos })}
        />
        <Switch
          title="Antes de venir"
          note={texts.length ? cap(texts.join(', ')) : 'Sin rellenar'}
          checked={site.showInfo}
          disabled={!site.canEdit}
          onChange={(showInfo) => void change({ showInfo })}
        />
      </IonList>

      <IonList inset style={{ margin: 0 }}>
        <IonItem lines="inset" routerLink="/tabs/home/web-invitados">
          <IonLabel className="ion-text-wrap">
            <div style={{ fontWeight: 700 }}>Programa y textos</div>
            <Muted>
              Qué momentos ven, cómo vestir, autobús, regalos y contacto
            </Muted>
          </IonLabel>
        </IonItem>
        <IonItem
          lines="none"
          button={site.canEdit}
          detail={site.canEdit}
          onClick={site.canEdit ? writeVenue : undefined}
        >
          <IonLabel className="ion-text-wrap">
            <div style={{ fontWeight: 700 }}>Qué contáis de la finca</div>
            <p style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>
              {site.venueText ?? 'Sin rellenar'}
            </p>
          </IonLabel>
        </IonItem>
      </IonList>

      <SectionTitle>Vuestras fotos</SectionTitle>
      <SitePhotos weddingId={weddingId} site={site} setSite={setSite} />

      <SectionTitle>Lo de cada invitado</SectionTitle>
      <div style={{ paddingInline: 4 }}>
        <Muted>
          {site.isPublished
            ? 'Solo lo ve cada uno, al entrar en la web con su cuenta.'
            : 'Ahora sale en el enlace con el que confirman. Al publicar la web, lo verá cada uno al entrar con su cuenta.'}
        </Muted>
      </div>
      <IonList inset style={{ margin: 0 }}>
        <Switch
          title="Su menú"
          note={menuNote(portal)}
          checked={portal.showMenu}
          disabled={!portal.canEdit || (!portal.menus && !portal.showMenu)}
          onChange={(showMenu) => changePortal({ showMenu })}
        />
        <Switch
          title="Pueden elegir menú"
          note={pickNote(site)}
          checked={site.guestsPickMenu}
          disabled={!site.canEdit || (!portal.menus && !site.guestsPickMenu)}
          onChange={(guestsPickMenu) => void change({ guestsPickMenu })}
        />
        {site.guestsPickMenu && site.canEdit && (
          <IonItem lines="inset">
            <IonInput
              type="date"
              label="Último día para elegir"
              labelPlacement="stacked"
              value={site.menuDeadline ?? site.picking.until ?? ''}
              onIonChange={(e) =>
                void change({ menuDeadline: e.detail.value || null })
              }
            />
          </IonItem>
        )}
        <Switch
          title="Su mesa"
          note={tablesNote(portal)}
          checked={portal.showTables}
          disabled={!portal.canEdit || (!portal.tables && !portal.showTables)}
          onChange={(showTables) => changePortal({ showTables })}
        />
      </IonList>

      <Choices weddingId={weddingId} canEdit={site.canEdit} />
    </>
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function pickNote(s: Site): string {
  if (!s.guestsPickMenu) return 'Ahora lo elegís vosotros o la organización';
  const { until, open } = s.picking;
  if (!open) return 'Cerrado: ya no lo pueden cambiar';
  const by = until ? ` hasta el ${dayName(until)}` : '';
  return s.isPublished
    ? `Desde la web${by}`
    : `Desde la web${by}. Antes tenéis que publicarla`;
}

/** Quién ha elegido qué, y quién tiene cuenta. */
function Choices({
  weddingId,
  canEdit,
}: {
  weddingId: string;
  canEdit: boolean;
}) {
  const { data, reload } = useChoices(weddingId);
  const [by, setBy] = useState<ChoiceFilter>('ALL');
  const [all, setAll] = useState(false);
  const [alert] = useIonAlert();
  useIonViewWillEnter(() => void reload());
  if (!data?.guests.length) return null;

  const names = new Map(data.menus.map((m) => [m.id, m.name]));
  const filters = choiceFilters(data);
  // El menú del filtro puede haberse quedado sin nadie.
  const now = filters.some((f) => f.key === by) ? by : 'ALL';
  const guests = filterChoices(data, now);
  const chosen = data.guests.filter((g) => g.menuId).length;

  async function remove(guestId: string) {
    const { error } = await removeAccount(weddingId, guestId);
    if (error) toast.warning(apiMessage(error, 'No se pudo quitar'));
    else toast.success('Cuenta quitada');
    void reload();
  }
  const askRemove = (g: (typeof guests)[number]) =>
    void alert({
      header: `¿Quitar la cuenta de ${g.name}?`,
      message:
        'Sirve si la creó otra persona o puso mal el email. Podrá crearla otra vez desde su invitación; su menú no cambia.',
      buttons: [
        { text: 'Dejarla', role: 'cancel' },
        {
          text: 'Quitarla',
          role: 'destructive',
          handler: () => void remove(g.guestId),
        },
      ],
    });

  return (
    <>
      <SectionTitle
        action={
          <Muted>
            {chosen} de {data.guests.length}
          </Muted>
        }
      >
        Qué menú tiene cada uno
      </SectionTitle>
      <div className="bodas-chips" role="group" aria-label="Filtrar por menú">
        {filters.map((f) => (
          <button
            key={f.key}
            type="button"
            aria-pressed={now === f.key}
            onClick={() => {
              setBy(f.key);
              setAll(false);
            }}
          >
            {f.label}
          </button>
        ))}
      </div>
      <IonList inset className="bodas-site__guests" style={{ margin: 0 }}>
        {guests.slice(0, all ? undefined : SHOWN).map((g) => (
          <IonItem
            key={g.guestId}
            lines="inset"
            button={canEdit && g.hasAccount}
            detail={false}
            onClick={canEdit && g.hasAccount ? () => askRemove(g) : undefined}
          >
            <IonLabel className="ion-text-wrap bodas-row">
              <div>
                {g.name}
                {(g.hasAccount || g.rsvpStatus === 'PENDING') && (
                  <Muted>
                    <br />
                    {[
                      g.rsvpStatus === 'PENDING' && 'Sin responder',
                      g.hasAccount && 'Con cuenta',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Muted>
                )}
              </div>
              <Muted>{(g.menuId && names.get(g.menuId)) || 'Sin elegir'}</Muted>
            </IonLabel>
          </IonItem>
        ))}
      </IonList>
      {!all && guests.length > SHOWN && (
        <IonButton fill="clear" onClick={() => setAll(true)}>
          Ver los {guests.length}
        </IonButton>
      )}
    </>
  );
}
