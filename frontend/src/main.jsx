import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, HashRouter } from 'react-router-dom';
import { LazyMotion } from 'framer-motion';
import App from './App.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';

import './design/design.css';

const loadMotion = () => import('./design/motionFeatures').then(module => module.default);

const Router = import.meta.env.MODE === 'android' ? HashRouter : BrowserRouter;

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Router>
      <ThemeProvider>
        <AuthProvider>
          <LazyMotion features={loadMotion} strict>
            <App />
          </LazyMotion>
        </AuthProvider>
      </ThemeProvider>
    </Router>
  </StrictMode>
);

if (import.meta.env.MODE === 'production' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/service-worker.js').catch(() => {});
  }, { once: true });
}
