import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import { App } from './App.tsx';
import { PrefsProvider } from './prefs.tsx';
import { unlockAudio } from './sound.ts';
import './styles.css';

// Browsers only allow sound after the user interacts with the page.
window.addEventListener('pointerdown', unlockAudio);
window.addEventListener('keydown', unlockAudio);

// Offline support (production builds only; see public/sw.js).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PrefsProvider>
      {/* Respect the system "reduce motion" setting for all animations. */}
      <MotionConfig reducedMotion="user">
        <App />
      </MotionConfig>
    </PrefsProvider>
  </StrictMode>,
);
