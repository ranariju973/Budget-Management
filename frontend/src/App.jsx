import { nativeRequest, nativeAvailable } from './services/nativeBridge';
import { useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useToaster, toast } from 'react-hot-toast';
import StatusToaster from './components/common/StatusToaster';
import { processOfflineQueue } from './services/syncService';
import { useAuth } from './context/AuthContext';
import Login from './pages/Login';

import Dashboard from './pages/Dashboard';
import JoinGroup from './pages/JoinGroup';
import OAuthCallback from './pages/OAuthCallback';
import ProtectedRoute from './components/common/ProtectedRoute';
import LoadingSpinner from './components/common/LoadingSpinner';

import { setupDailyReminders } from './services/notificationService';

import { App as CapacitorApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';

function AppNotifications() {
  useEffect(()=>{
    const receive=event=>{
      const notice=event.detail;
      if(!notice?.id || typeof notice.title!=='string')return;
      const key='auth-notice:'+notice.id;
      if(!sessionStorage.getItem(key)) {sessionStorage.setItem(key,'1');(notice.kind==='error'?toast.error:toast.success)(notice.title,{id:key});}
      nativeRequest('/native/notice-consumed','POST',{id:notice.id}).catch(()=>{});
    };
    if(nativeAvailable()) nativeRequest('/native/notice').then(detail=>receive({detail})).catch(()=>{});
    window.addEventListener('finkart-auth-notice',receive);
    return()=>window.removeEventListener('finkart-auth-notice',receive);
  },[]);
  const { toasts, handlers } = useToaster({ duration: 4500 });
  return <div className="status-toast-host" onMouseEnter={handlers.startPause} onMouseLeave={handlers.endPause} onFocus={handlers.startPause} onBlur={handlers.endPause}>
    <StatusToaster showControls={false} accent="#f97316" variant="tinted" max={3}
      theme={document.documentElement.classList.contains('dark') ? 'dark' : 'light'}
      toasts={toasts.filter(t => t.visible).map(t => ({ id: t.id, kind: t.type === 'error' ? 'error' : t.type === 'success' ? 'success' : 'info', title: typeof t.message === 'string' ? t.message : 'FinKart notification', persist: t.type === 'loading' || t.duration === Infinity }))}
      onDismiss={t => toast.dismiss(String(t.id))} />
  </div>;
}
function App() {
  const { loading, isAuthenticated } = useAuth();

  useEffect(() => {
    const handleOnline = () => {
      if (!nativeAvailable()) processOfflineQueue();
    };
    const handleOffline = () => {
      window.dispatchEvent(new Event("outbox-changed"));
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Initial check on load
    if (navigator.onLine) {
      if (!nativeAvailable()) processOfflineQueue();
    }

    setupDailyReminders();

    // Capacitor App URL Listener for Deep Linking OAuth Redirects
    if (Capacitor.isNativePlatform()) {
      CapacitorApp.addListener('appUrlOpen', async (data) => {
        // Handle both older https scheme and new custom finkart:// scheme
        if (data.url.includes('oauth-callback') || data.url.includes('auth-callback')) {
          const parsedUrl = new URL(data.url);
          const token = parsedUrl.searchParams.get('token');
          if (token) {
            await Browser.close();
            window.location.href = `/oauth-callback?token=${token}`;
          }
        }
      });
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (Capacitor.isNativePlatform()) {
        CapacitorApp.removeAllListeners();
      }
    };
  }, []);

  if (loading) return <><AppNotifications /><LoadingSpinner /></>;

  return (
    <>
      {/* Global Toast Notifications */}
      <AppNotifications />

      <Routes>
        {/* Public Routes */}
        <Route
          path="/login"
          element={isAuthenticated ? <Navigate to="/" replace /> : <Login />}
        />
        <Route
          path="/signup"
          element={isAuthenticated ? <Navigate to="/" replace /> : <Login register />}
        />
        <Route
          path="/oauth-callback"
          element={isAuthenticated ? <Navigate to="/" replace /> : <OAuthCallback />}
        />
        <Route
          path="/auth-switch-demo"
          element={isAuthenticated ? <Navigate to="/" replace /> : <Login />}
        />

        {/* Protected Routes */}
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <Dashboard />
            </ProtectedRoute>
          }
        />
        <Route path="/join/:token" element={<JoinGroup />} />

        {/* Catch-all redirect */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}

export default App;
