import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/fonts.css';
import './styles/suite.css';
import './styles/studio-common.css';
import './studies/fourier/fourier.css';
import './styles/studio3d.css';
import { initPrismCore } from './shared/wasm/prismCore';
import { I18nProvider } from './shared/i18nContext';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { App } from './App';

// Pre-warm optional zero-dependency Rust/WASM compute core without blocking first paint.
void initPrismCore();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <I18nProvider>
      <AppErrorBoundary>
        <App />
      </AppErrorBoundary>
    </I18nProvider>
  </React.StrictMode>,
);
