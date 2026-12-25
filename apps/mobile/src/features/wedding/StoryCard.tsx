import { IonButton } from '@ionic/react';
import { useMemo } from 'react';
import { weddingStory, type StoryOffer } from './story';
import { StoryCanvas } from './StoryCanvas';
import type { MyWedding } from './use-my-wedding';

/** En Inicio, la historia que toca hoy. */
export function StoryCard({
  offer,
  wedding,
  siteUrl,
  onDismiss,
}: {
  offer: StoryOffer;
  wedding: MyWedding;
  siteUrl?: string;
  onDismiss: () => void;
}) {
  const story = useMemo(
    () => weddingStory(wedding, offer.kind, siteUrl),
    [wedding, offer.kind, siteUrl],
  );
  return (
    <section
      className="bodas-card bodas-story-card"
      aria-label="Historia para Instagram"
    >
      <div>
        <StoryCanvas story={story} width={354} />
      </div>
      <div>
        <h3>¿Lo contáis en Instagram?</h3>
        <p>{offer.text}</p>
        <IonButton
          expand="block"
          routerLink={`/tabs/home/historia?tipo=${offer.kind}`}
        >
          Verla
        </IonButton>
        <IonButton expand="block" fill="clear" onClick={onDismiss}>
          Ahora no
        </IonButton>
      </div>
    </section>
  );
}
