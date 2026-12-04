import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Share, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { router, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { API_URL, request, useApp } from '../lib/state';
import Native, { EntryKind, Session } from '../lib/native';
import html from '../designHtml';

const financialPaths: Record<string, EntryKind> = { '/income-entries': 'income', '/expenses': 'expense', '/borrows': 'borrow', '/lends': 'lend' };
export default function SharedDesign({ initialPath }: { initialPath?: string } = {}) {
  const { ready, session, signIn, logout, refresh, revision, locked } = useApp();
  const web = useRef<WebView<object>>(null);
  const { top, bottom, left, right } = useSafeAreaInsets();
  const focused = useIsFocused();
  const [initialInsets] = useState(() => ({ top, bottom }));
  const updateInsets = useCallback(() => {
    web.current?.injectJavaScript(`document.documentElement.style.setProperty('--safe-top', '${top}px');document.documentElement.style.setProperty('--safe-bottom', '${bottom}px');true;`);
  }, [top, bottom]);
  useEffect(updateInsets, [updateInsets]);
  const deliverNotice = useCallback(async () => {
    updateInsets();
    const value = await AsyncStorage.getItem('authNotice');
    if(initialPath && value && JSON.parse(value).kind === 'success') return;
    if(value) web.current?.injectJavaScript(`window.dispatchEvent(new CustomEvent('finkart-auth-notice',{detail:${value.replaceAll('<','\\u003c')}}));true;`);
  },[updateInsets,initialPath]);
  const source = useMemo(() => {
    const user = session ? { id: session.userId, _id: session.userId, name: session.name, email: session.email } : null;
    const bootstrap = `
      document.documentElement.style.setProperty('--safe-top', '${initialInsets.top}px');
      document.documentElement.style.setProperty('--safe-bottom', '${initialInsets.bottom}px');
      const session = ${JSON.stringify(user).replaceAll('<', '\\u003c')};
      if(session) { localStorage.setItem('token', 'native.'+btoa(JSON.stringify({id:session.id,exp:4102444800}))+'.native'); localStorage.setItem('finkart:user:'+session.id, JSON.stringify(session)); }
      else localStorage.removeItem('token');
      if (!location.hash && ${JSON.stringify(Boolean(initialPath))}) history.replaceState(null, '', '#' + ${JSON.stringify(initialPath || '').replaceAll('<', '\\u003c')});
    `;
    return { html: html.replace('__FINKART_BOOTSTRAP__', () => bootstrap), baseUrl: 'https://finkart.local/' };
  }, [initialPath, session, initialInsets]);
  useEffect(() => { web.current?.injectJavaScript("window.dispatchEvent(new Event('finance-synced'));true;"); }, [revision]);
  async function onMessage(event: WebViewMessageEvent) {
    let id: string | undefined;
    let requestAccount: Session | null = null;
    try {
      const message = JSON.parse(event.nativeEvent.data);
      id = message.id;
      const { path, method, body, owner } = message;
      if (typeof id !== 'string' || typeof path !== 'string' ||
          !/^\/(auth|income-entries|expenses|borrows|lends|dashboard|summary|budget-goals|search|transactions|split-groups|native)(\/|\?|$)/.test(path) ||
          /[\\.#%]/.test(path.split('?')[0]) ||
          !['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
        throw new Error('Unsupported request');
      }
      const stored = await Native.getSession();
      const account: Session | null = stored ? JSON.parse(stored) : null;
      const publicRequest = (method === 'POST' && ['/auth/login', '/auth/signup', '/native/google','/native/notice-consumed'].includes(path)) || (method === 'GET' && path === '/native/notice');
      if (locked) throw Object.assign(new Error("Unlock FinKart first."), { status: 423 });
      if (!publicRequest && (!account || account.userId !== owner)) {
        throw Object.assign(new Error('Sign in with the account that created this request.'), { status: 409 });
      }
      requestAccount = publicRequest ? null : account;
      let data;
      if (path === '/native/logout') { await logout(); data = {}; }
      else if (path === '/native/share') { await Share.share({ message: String(body?.message || '') }); data = {}; }
      else if (path === '/native/notice') { const notice = await AsyncStorage.getItem('authNotice'); data = notice && !(initialPath && JSON.parse(notice).kind === 'success') ? JSON.parse(notice) : null; }
      else if (path === '/native/notice-consumed') { const notice = await AsyncStorage.getItem('authNotice'); if(notice && JSON.parse(notice).id === body?.id) await AsyncStorage.removeItem('authNotice'); data = {}; }
      else if (path === '/native/status') { data = JSON.parse(await Native.status()); }
      else if (path === '/native/resolve') { await Native.resolve(body.id, body.keep, String(body.revision || '0')); data = JSON.parse(await Native.status()); }
      else if (path === '/native/retry') { await Native.retry(); data = JSON.parse(await Native.status()); }
      else if (path === '/native/settings') { router.push('/profile'); data = {}; }
      else if (path === '/native/google') {
        if (typeof body?.invite === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(body.invite)) {
          await AsyncStorage.setItem('pendingInvite', body.invite);
        } else {
          await AsyncStorage.removeItem('pendingInvite');
        }
        const verifier = Crypto.randomUUID().replaceAll('-','') + Crypto.randomUUID().replaceAll('-','');
        await SecureStore.setItemAsync('oauth_verifier', verifier);
        const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, { encoding: Crypto.CryptoEncoding.BASE64 });
        const challenge = hash.replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
        await WebBrowser.openBrowserAsync(API_URL + '/auth/google/mobile?challenge=' + challenge);
        data = {};
      } else if (['/auth/login','/auth/signup'].includes(path) && method === 'POST') {
        const { token, _id, name, email } = await request(path, undefined, method, body);
        await AsyncStorage.setItem('authNotice', JSON.stringify({id:Crypto.randomUUID(),kind:'success',title:path === '/auth/signup' ? 'Account created successfully' : 'Signed in successfully'}));
        try { await signIn(token); } catch(error) { await AsyncStorage.removeItem('authNotice'); throw error; }
        data = { _id, name, email };
      } else {
        if (!account) throw new Error('Sign in first');
        if (method === 'GET' && !JSON.parse(await Native.status()).online) throw new Error('No connection. Showing saved data.');
        const parts = path.split('/');
        if (['PUT','DELETE'].includes(method) && financialPaths['/' + parts[1]] && parts.length === 3) {
          const key = await Native.enqueueMutation(account.userId, financialPaths['/' + parts[1]], method.toLowerCase(), parts[2], JSON.stringify(body || {}));
          await refresh(); data = { ...body, _id: parts[2], pending: true, operationId: key };
        } else if (method === 'POST' && financialPaths[path]) {
          const key = await Native.enqueue(account.userId, financialPaths[path], JSON.stringify(body));
          await refresh();
          data = { ...body, _id: 'pending:' + key, pending: true };
        } else {
          data = await request(path, account.token, method, body);
          if (path === '/auth/account' && method === 'DELETE') { await Native.clearAccountData(); await logout(); }
        }
      }
      web.current?.injectJavaScript('window.finkartReply?.(' + JSON.stringify({ id, data }) + ');true;');
    } catch (e: any) {
      if (e.status === 401 && requestAccount) {
        const current = await Native.getSession();
        if (current && JSON.parse(current).token === requestAccount.token) await logout();
      }
      if (id) web.current?.injectJavaScript('window.finkartReply?.(' + JSON.stringify({ id, error: e.message, status: e.status || 0 }) + ');true;');
    }
  }
  if (!ready || locked) return null;
  return <View style={{ flex: 1, paddingLeft: left, paddingRight: right, backgroundColor: '#5a0000' }}>
    {focused && <StatusBar style="light" />}
    <WebView<object> ref={web} source={source} onMessage={onMessage} onLoadEnd={deliverNotice}
      originWhitelist={['https://finkart.local', 'about:blank']}
      onShouldStartLoadWithRequest={request => request.url === 'about:blank' || request.url.startsWith('https://finkart.local/')}
      javaScriptCanOpenWindowsAutomatically={false} allowFileAccess={false}
      mixedContentMode="never" setSupportMultipleWindows={false}
      onError={() => Alert.alert('Could not open FinKart', 'Close and reopen the app to reload the bundled design.')}
    />
  </View>;
}
