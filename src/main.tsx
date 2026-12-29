import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GlobalFeedbackOverlay } from './components/GlobalFeedbackOverlay';
import { initPwaInstallListener } from './lib/pwaInstall';
import { initGlobalFeedback } from './lib/uiNotify';
import './styles/index.css';

initPwaInstallListener();
initGlobalFeedback();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
      <GlobalFeedbackOverlay />
    </ErrorBoundary>
  </React.StrictMode>
);
