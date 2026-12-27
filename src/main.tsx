import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { initAppUpdateWatcher } from './hooks/usePWA';
import { LanguageProvider } from './lib/i18n';
import './index.css';

initAppUpdateWatcher();

createRoot(document.getElementById('root')!).render(
  <LanguageProvider>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </LanguageProvider>
);
