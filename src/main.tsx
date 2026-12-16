import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { registerServiceWorker } from './pwa/registerServiceWorker';
import { UpdatePrompt } from './pwa/UpdatePrompt';
// Nunito ships from our own origin (ADR 0011): no font request leaves the app.
import '@fontsource-variable/nunito';
import { loadHapticsPreference } from './lib/haptics';
import './styles/global.css';

void loadHapticsPreference();

const root = document.getElementById('app');
if (!root) throw new Error('Missing #app element');

createRoot(root).render(
  <StrictMode>
    <App />
    <UpdatePrompt />
  </StrictMode>,
);

// Offline support only in the built app: the dev server must always serve fresh code.
if (import.meta.env.PROD) {
  registerServiceWorker({
    swUrl: `${import.meta.env.BASE_URL}sw.js`,
    scope: import.meta.env.BASE_URL,
  }).catch(() => undefined);
}
