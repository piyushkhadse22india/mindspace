import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { CrashGuard } from './components/CrashGuard';
import { WholePageProblem } from './features/problem/ProblemScreen';
import { readLaunchCapture } from './app/launchCapture';
import { registerServiceWorker } from './pwa/registerServiceWorker';
// Nunito ships from our own origin (ADR 0011): no font request leaves the app.
import '@fontsource-variable/nunito';
import { isNight } from './domain/night';
import { showLight, wantsLight } from './lib/appearance';
import { loadHapticsPreference } from './lib/haptics';
import { whenStyled } from './lib/whenStyled';
import './styles/global.css';

// Before anything is drawn, so a light page never opens dark first, nor a bright one at night.
showLight(wantsLight() && !isNight(new Date(), 'auto'));
void loadHapticsPreference();
// Shortcut and share target (ADR 0013): read and clear the launch address before anything renders.
readLaunchCapture();

const root = document.getElementById('app');
if (!root) throw new Error('Missing #app element');

whenStyled(() => {
  createRoot(root).render(
    <StrictMode>
      <CrashGuard fallback={() => <WholePageProblem />}>
        <App />
      </CrashGuard>
    </StrictMode>,
  );
});

// Offline support only in the built app: the dev server must always serve fresh code.
if (import.meta.env.PROD) {
  registerServiceWorker({
    swUrl: `${import.meta.env.BASE_URL}sw.js`,
    scope: import.meta.env.BASE_URL,
  }).catch(() => undefined);
}
