import { IonIcon, IonRouterLink } from '@ionic/react';
import { chevronForward } from 'ionicons/icons';
import { shortDay, type Survey } from './survey';

/** Invitación a contestar, mientras se pueda y no lo hayan hecho. */
export function SurveyCard({ survey }: { survey: Survey }) {
  return (
    <IonRouterLink routerLink="/tabs/home/encuesta">
      <span className="bodas-survey">
        <span>
          <strong>¿Y vosotros, qué tal?</strong>
          <span>
            Contadnos cómo fue.
            {survey.closesOn && ` Hasta el ${shortDay(survey.closesOn)}.`}
          </span>
        </span>
        <IonIcon icon={chevronForward} aria-hidden="true" />
      </span>
    </IonRouterLink>
  );
}
