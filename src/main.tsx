import { createRoot } from 'react-dom/client';
import { ensurePwaServiceWorkerRegistered } from './hooks/usePWAInstall';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', () => {
    try {
      const lastReload = Number(sessionStorage.getItem('amaro_chunk_reload_at') || '0');
      if (Date.now() - lastReload > 30_000) {
        sessionStorage.setItem('amaro_chunk_reload_at', String(Date.now()));
        window.location.reload();
      }
    } catch {
      // ignore storage errors
    }
  });

  ensurePwaServiceWorkerRegistered();
}

createRoot(document.getElementById('root')!).render(<App />);
