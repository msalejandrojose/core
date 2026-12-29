import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import {
  IonButton,
  IonIcon,
  IonLabel,
  IonSegment,
  IonSegmentButton,
  useIonViewWillEnter,
} from '@ionic/react';
import { openOutline } from 'ionicons/icons';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ux';
import { toast } from '@/lib/toast';
import { apiMessage } from './format';
import { savePortal, usePortal, type PortalPatch } from './portal';
import { saveSite, useSite, type Site, type SitePatch } from './site';
import SiteContent from './SiteContent';
import SiteLook from './SiteLook';
import SiteShare from './SiteShare';
import { Muted, Pill, Screen } from './ui';
import { useMyWedding } from './use-my-wedding';

type Tab = 'content' | 'look' | 'share';

/** Lo que comparten las tres pestañas. */
export interface SiteTabProps {
  weddingId: string;
  site: Site;
  setSite: (s: Site) => void;
  /** Guarda al momento. Devuelve si se ha podido. */
  change: (body: SitePatch) => Promise<boolean>;
}

/** La web de la boda: qué enseña, cómo se ve y con quién se comparte. */
export default function SitePage() {
  const wedding = useMyWedding();
  const weddingId = wedding.status === 'ok' ? wedding.wedding.id : undefined;
  const { data, setData, error, reload } = useSite(weddingId);
  const portal = usePortal(weddingId);
  const [tab, setTab] = useState<Tab>('content');
  // Desde los primeros pasos se llega a ?ver=estilo, y al volver de la
  // historia, a ?ver=compartir.
  const { pathname, search } = useLocation();
  useEffect(() => {
    if (!pathname.endsWith('/web')) return;
    const see = new URLSearchParams(search).get('ver');
    if (see === 'estilo') setTab('look');
    if (see === 'compartir') setTab('share');
  }, [pathname, search]);
  // Con dos toques seguidos, la respuesta del primero no deshace el segundo.
  const last = useRef(0);

  const reloadAll = () => Promise.all([reload(), portal.reload()]);
  useIonViewWillEnter(() => {
    if (weddingId) void reloadAll();
  });

  async function change(body: SitePatch): Promise<boolean> {
    if (!data || !weddingId) return false;
    const turn = ++last.current;
    // La dirección, cuando la API diga que está libre.
    setData({ ...data, ...body, slug: data.slug });
    const res = await saveSite(weddingId, body);
    if (res.data) {
      if (turn === last.current) setData(res.data);
      return true;
    }
    toast.warning(apiMessage(res.error, 'No se pudo guardar'));
    if (turn === last.current) setData(data);
    void reload();
    return false;
  }

  async function changePortal(
    body: Pick<PortalPatch, 'showMenu' | 'showTables'>,
  ) {
    if (!portal.data || !weddingId) return;
    const before = portal.data;
    portal.setData({ ...before, ...body });
    const res = await savePortal(weddingId, body);
    if (res.data) portal.setData(res.data);
    else {
      portal.setData(before);
      toast.warning(apiMessage(res.error, 'No se pudo guardar'));
    }
  }

  const shell = (children: ReactNode) => (
    <Screen
      title="Vuestra web"
      back="/tabs/home"
      onRefresh={reloadAll}
      end={
        data ? (
          <IonButton
            href={data.previewUrl}
            target="_blank"
            rel="noreferrer"
            aria-label="Ver la web"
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
  if ((error && !data) || (portal.error && !portal.data))
    return shell(<ErrorState onRetry={() => void reloadAll()} />);
  if (!data || !portal.data || !weddingId)
    return shell(<SkeletonList rows={6} />);

  const props: SiteTabProps = {
    weddingId,
    site: data,
    setSite: (s) => {
      last.current++;
      setData(s);
    },
    change,
  };
  return shell(
    <>
      <div className="bodas-site__status">
        {data.isPublished ? (
          <Pill tone="green">Publicada</Pill>
        ) : (
          <>
            <Pill tone="amber">Sin publicar</Pill>
            <Muted>Solo la veis vosotros.</Muted>
          </>
        )}
      </div>
      <IonSegment
        value={tab}
        onIonChange={(e) => setTab(e.detail.value as Tab)}
      >
        <IonSegmentButton value="content">
          <IonLabel>Contenido</IonLabel>
        </IonSegmentButton>
        <IonSegmentButton value="look">
          <IonLabel>Estilo</IonLabel>
        </IonSegmentButton>
        <IonSegmentButton value="share">
          <IonLabel>Compartir</IonLabel>
        </IonSegmentButton>
      </IonSegment>
      {tab === 'content' && (
        <SiteContent
          {...props}
          portal={portal.data}
          changePortal={(b) => void changePortal(b)}
        />
      )}
      {tab === 'look' && <SiteLook {...props} />}
      {tab === 'share' && <SiteShare {...props} />}
    </>,
  );
}
