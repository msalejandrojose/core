import React from 'react';
import { createRoot } from 'react-dom/client';
import { setupIonicReact } from '@ionic/react';
import App from './App';
import { apiConfigured } from './api/config';
import { MissingApiUrl } from './app/MissingApiUrl';
import { ThemeProvider } from './theme/ThemeProvider';
import { installSessionKeepAlive } from './lib/session';
import { notifyAppReady } from './lib/live-update';
import { installOtaNotices } from './lib/ota-notices';
import './i18n';

/* CSS base de Ionic (mínimo necesario para el layout y la tipografía). */
import '@ionic/react/css/core.css';
import '@ionic/react/css/normalize.css';
import '@ionic/react/css/structure.css';
import '@ionic/react/css/typography.css';
import '@ionic/react/css/padding.css';
import '@ionic/react/css/flex-utils.css';

/* Tema de Core: mapea el design system (greige + clay) a las variables Ionic. */
import './theme/tokens.css';
import './theme/components.css';
import '@fontsource-variable/plus-jakarta-sans';
import './theme/bodas.css';

// `mode: 'ios'` fija el look iOS en todas las plataformas (coherente con el
// norte estético de las capturas). Quitar para transiciones material en Android.
setupIonicReact({ mode: 'ios' });

// La sesión no caduca a la hora: se renueva con el refresh token.
installSessionKeepAlive();

const container = document.getElementById('root');
if (!container) throw new Error('No se encontró el elemento #root');

createRoot(container).render(
  <React.StrictMode>
    {apiConfigured ? (
      <ThemeProvider>
        <App />
      </ThemeProvider>
    ) : (
      // Build sin VITE_API_URL: sin esto la app se quedaba en blanco.
      <MissingApiUrl />
    )}
  </React.StrictMode>,
);

// La web ya pinta: el plugin de actualizaciones en caliente no tiene que volver atrás.
notifyAppReady();
// «Hay una versión nueva» al bajarla y «La app se ha actualizado» al abrir con ella.
installOtaNotices();
