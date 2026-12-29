import { useState } from 'react';
import {
  IonButton,
  IonIcon,
  IonInput,
  IonItem,
  IonLabel,
  IonList,
  IonRadio,
  IonRadioGroup,
  useIonAlert,
} from '@ionic/react';
import { copyOutline, logoInstagram, shareOutline } from 'ionicons/icons';
import { toast } from '@/lib/toast';
import { siteBase, typedSlug, type Site } from './site';
import type { SiteTabProps } from './SitePage';
import { Muted, SectionTitle } from './ui';

/** La dirección, quién entra y si está publicada. */
export default function SiteShare({ site, change }: SiteTabProps) {
  const [slug, setSlug] = useState(site.slug);
  const [saving, setSaving] = useState(false);
  const [alert] = useIonAlert();
  const changed = slug !== site.slug;

  async function save(body: Parameters<typeof change>[0]) {
    setSaving(true);
    const ok = await change(body);
    setSaving(false);
    return ok;
  }

  const saveSlug = () => {
    const run = () =>
      void save({ slug }).then((ok) => ok && toast.success('Guardada'));
    if (!site.isPublished) return run();
    // Ya la han podido mandar.
    void alert({
      header: '¿Cambiar la dirección?',
      message: 'La de antes dejará de funcionar. Tendréis que mandar la nueva.',
      buttons: [
        { text: 'Dejar la de antes', role: 'cancel' },
        { text: 'Cambiarla', handler: run },
      ],
    });
  };

  const publish = () =>
    void alert({
      header: '¿Publicar vuestra web?',
      message: `Cada invitado creará su cuenta desde su invitación para ver lo suyo. Su menú y su mesa pasan a la web y dejan de salir en el enlace con el que confirma.`,
      buttons: [
        { text: 'Todavía no', role: 'cancel' },
        {
          text: 'Publicar',
          handler: () =>
            void save({ published: true }).then(
              (ok) => ok && toast.success('¡Ya está publicada!'),
            ),
        },
      ],
    });
  const hide = () =>
    void alert({
      header: '¿Ocultar la web?',
      message:
        'Nadie podrá abrirla hasta que la publiquéis otra vez. No se borra nada.',
      buttons: [
        { text: 'Dejarla publicada', role: 'cancel' },
        { text: 'Ocultarla', handler: () => void save({ published: false }) },
      ],
    });

  async function copy() {
    try {
      await navigator.clipboard.writeText(site.url);
      toast.success('Enlace copiado');
    } catch {
      toast.warning('No se pudo copiar: mantened pulsada la dirección');
    }
  }
  async function share() {
    try {
      await navigator.share({ title: 'Nuestra boda', url: site.url });
    } catch {
      // Se ha cerrado sin elegir a nadie.
    }
  }

  return (
    <>
      <div className="bodas-card" style={{ display: 'grid', gap: 12 }}>
        <div>
          <div style={{ fontWeight: 800 }}>
            {site.isPublished
              ? 'La web está publicada'
              : 'La web aún no está publicada'}
          </div>
          <Muted>
            {site.isPublished
              ? 'Los cambios se ven al momento.'
              : 'Miradla con calma y publicadla cuando os guste.'}
          </Muted>
        </div>
        {site.canEdit && (
          <IonButton
            fill={site.isPublished ? 'outline' : 'solid'}
            disabled={saving}
            onClick={site.isPublished ? hide : publish}
          >
            {site.isPublished ? 'Ocultarla' : 'Publicar la web'}
          </IonButton>
        )}
      </div>

      <div
        className="bodas-card bodas-form"
        style={{ display: 'grid', gap: 12 }}
      >
        <IonInput
          className="core-field"
          label="Vuestra dirección"
          labelPlacement="stacked"
          fill="outline"
          autocapitalize="off"
          autocorrect="off"
          maxlength={60}
          disabled={!site.canEdit}
          value={slug}
          onIonInput={(e) => {
            const v = typedSlug(e.detail.value ?? '');
            setSlug(v);
            e.target.value = v;
          }}
        />
        <span className="bodas-site__url">
          {siteBase(site)}
          <strong>{slug}</strong>
        </span>
        {changed ? (
          <IonButton disabled={saving || slug.length < 3} onClick={saveSlug}>
            Guardar la dirección
          </IonButton>
        ) : (
          site.isPublished && (
            <div className="bodas-actions">
              <IonButton onClick={() => void copy()}>
                <IonIcon slot="start" icon={copyOutline} aria-hidden="true" />
                Copiar el enlace
              </IonButton>
              {'share' in navigator && (
                <IonButton fill="outline" onClick={() => void share()}>
                  <IonIcon
                    slot="start"
                    icon={shareOutline}
                    aria-hidden="true"
                  />
                  Compartir
                </IonButton>
              )}
            </div>
          )
        )}
      </div>

      <IonList inset style={{ margin: 0 }}>
        <IonItem button detail lines="none" routerLink="/tabs/home/historia">
          <IonIcon
            slot="start"
            icon={logoInstagram}
            color="primary"
            aria-hidden="true"
          />
          <IonLabel className="ion-text-wrap">
            <strong>Historia de Instagram</strong>
            <p>Una imagen lista para contar vuestra boda</p>
          </IonLabel>
        </IonItem>
      </IonList>

      <SectionTitle>Quién puede entrar</SectionTitle>
      <IonRadioGroup
        value={site.access}
        onIonChange={(e) =>
          void change({ access: e.detail.value as Site['access'] })
        }
      >
        <IonList inset style={{ margin: 0 }}>
          <Access
            value="ANYONE"
            disabled={!site.canEdit}
            title="Cualquiera con la dirección"
            note="Ve la web, pero no el menú, la mesa ni los regalos."
          />
          <Access
            value="GUESTS"
            disabled={!site.canEdit}
            title="Solo vuestros invitados"
            note="Hay que entrar con la cuenta para ver cualquier cosa."
          />
        </IonList>
      </IonRadioGroup>
      <Muted>
        En los dos casos pedimos a Google y demás buscadores que no la muestren.
      </Muted>
    </>
  );
}

function Access({
  value,
  title,
  note,
  disabled,
}: {
  value: Site['access'];
  title: string;
  note: string;
  disabled: boolean;
}) {
  return (
    <IonItem lines="inset">
      <IonRadio
        value={value}
        disabled={disabled}
        className="bodas-radio"
        labelPlacement="end"
        justify="start"
      >
        <div style={{ padding: '10px 0' }}>
          <div style={{ fontWeight: 700 }}>{title}</div>
          <Muted>{note}</Muted>
        </div>
      </IonRadio>
    </IonItem>
  );
}
