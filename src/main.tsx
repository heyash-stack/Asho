import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import './index.css';
import App from './App';

// Register PWA service worker for offline shell & runtime caching
registerSW({
  immediate: true,
  onOfflineReady() {
    console.info('Asho PWA is cached and ready for slow/offline networks.');
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
