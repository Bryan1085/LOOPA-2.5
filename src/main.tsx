/// <reference types="vite-plugin-pwa/client" />

import { registerSW } from 'virtual:pwa-register';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './styles.css';

const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000;

registerSW({
  immediate: true,
  onNeedReload: () => window.location.reload(),
  onRegisteredSW: (_url, registration) => {
    if (!registration) return;
    window.setInterval(() => {
      void registration.update();
    }, UPDATE_CHECK_INTERVAL_MS);
  },
  onRegisterError: (error) => {
    console.error('LOOPA PWA update registration failed:', error);
  },
});

createRoot(document.getElementById('root')!).render(<App />);
