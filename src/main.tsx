import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import StorefrontApp from './StorefrontApp';
import { AuthProvider } from './AuthContext';
import { UndoRedoProvider } from './contexts/UndoRedoContext';
import './index.css';

const isDesignPreview = import.meta.env.DEV && window.location.pathname === '/__design/13b';
const PrecisionPreview = import.meta.env.DEV ? lazy(() => import('./design/precision/PrecisionPreview')) : null;

// In development mode, purge any legacy ServiceWorkers and CacheStorage so developers and users always see fresh Vite HMR code
if (typeof window !== 'undefined') {
  if (import.meta.env.DEV) {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistrations().then((registrations) => {
        for (const reg of registrations) {
          reg.unregister().then((success) => {
            if (success) console.log('[PWA] Unregistered stale dev serviceWorker:', reg.scope);
          });
        }
      });
    }
    if ('caches' in window) {
      caches.keys().then((keys) => {
        for (const key of keys) {
          caches.delete(key).then(() => console.log('[PWA] Cleared stale cache:', key));
        }
      });
    }
  } else if (!isDesignPreview && 'serviceWorker' in navigator) {
    try {
      registerSW({
        immediate: true,
        onRegisterError(error) {
          console.warn('[PWA] ServiceWorker registration skipped (SSL/Origin):', error?.message || error);
        },
      });
    } catch (err) {
      console.warn('[PWA] ServiceWorker registration bypassed:', err);
    }
  }
}

const isShop = typeof window !== 'undefined' && 
  (window.location.hostname.startsWith('shop.') || window.location.search.includes('mode=shop'));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isDesignPreview && PrecisionPreview ? (
      <Suspense fallback={<p role="status">Loading design preview…</p>}><PrecisionPreview /></Suspense>
    ) : isShop ? (
      <StorefrontApp />
    ) : (
      <AuthProvider>
        <UndoRedoProvider>
          <App />
        </UndoRedoProvider>
      </AuthProvider>
    )}
  </StrictMode>,
);
