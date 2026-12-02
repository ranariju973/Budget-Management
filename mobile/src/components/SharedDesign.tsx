import React, { useEffect, useMemo, useRef } from 'react';
import { Alert, Share } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { router } from 'expo-router';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { API_URL, request, useApp } from '../lib/state';
import Native, { EntryKind } from '../lib/native';
import html from '../designHtml';

const financialPaths: Record<string, EntryKind> = { '/income-entries': 'income', '/expenses': 'expense', '/borrows': 'borrow', '/lends': 'lend' };
export default function SharedDesign() {
  const { ready, session, signIn, logout, refresh, revision } = useApp();
  const web = useRef<WebView<object>>(null);
  const source = useMemo(() => {
    const user = session ? { id: session.userId, _id: session.userId, name: session.name, email: session.email } : null;
    const bootstrap = `
      const session = ${JSON.stringify(user).replaceAll('<', '\\u003c')};
      if(session) { localStorage.setItem('token', 'native.'+btoa(JSON.stringify({id:session.id,exp:4102444800}))+'.native'); localStorage.setItem('finkart:user:'+session.id, JSON.stringify(session)); }
      else localStorage.removeItem('token');
    `;
    return { html: html.replace('__FINKART_BOOTSTRAP__', bootstrap), baseUrl: 'https://finkart.local/' };
  }, [session]);
  useEffect(() => { web.current?.injectJavaScript("window.dispatchEvent(new Event('finance-synced'));true;"); }, [revision]);
  async function onMessage(event: WebViewMessageEvent) {
    let id: string | undefined;
    try {
      const message = JSON.parse(event.nativeEvent.data);
      id = message.id;
      const { path, method, body, owner } = message;
      const stored = await Native.getSession();
      const account = stored ? JSON.parse(stored) : null;
      const publicRequest = ['/auth/login', '/auth/signup', '/native/google'].includes(path);
      if (!publicRequest && (!account || account.userId !== owner)) throw Object.assign(new Error('Sign in with the account that created this request.'), { status: 401 });
      if (typeof id !== 'string' || typeof path !== 'string' || !/^\/(auth|income-entries|expenses|borrows|lends|dashboard|summary|budget-goals|search|transactions|split-groups|native)(\/|\?|$)/.test(path) || !['GET','POST','PUT','PATCH','DELETE'].includes(method)) throw new Error('Unsupported request');
      let data;
      if (path === '/native/logout') { await logout(); data = {}; }
      else if (path === '/native/share') { await Share.share({ message: String(body?.message || '') }); data = {}; }
      else if (path === '/native/status') { data = JSON.parse(await Native.status()); }
      else if (path === '/native/retry') { await Native.retry(); data = JSON.parse(await Native.status()); }
      else if (path === '/native/settings') { router.push('/profile'); data = {}; }
      else if (path === '/native/google') {
        const verifier = Crypto.randomUUID().replaceAll('-','') + Crypto.randomUUID().replaceAll('-','');
        await SecureStore.setItemAsync('oauth_verifier', verifier);
        const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, { encoding: Crypto.CryptoEncoding.BASE64 });
        const challenge = hash.replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
        await WebBrowser.openBrowserAsync(API_URL + '/auth/google/mobile?challenge=' + challenge);
        data = {};
      } else if (['/auth/login','/auth/signup'].includes(path) && method === 'POST') {
        const response = await request(path, undefined, method, body);
        await signIn(response.token);
        // Only a local UI identity is returned to the embedded screens.
        data = { ...response, token: 'native.' + btoa(JSON.stringify({ id: response._id || response.id, exp: 4102444800 })) + '.native' };
      } else {
                if (method === 'POST' && financialPaths[path]) {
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
      if (e.status === 401) await logout();
      if (id) web.current?.injectJavaScript('window.finkartReply?.(' + JSON.stringify({ id, error: e.message, status: e.status || 0 }) + ');true;');
    }
  }
  if (!ready) return null;
  return <SafeAreaView style={{ flex: 1, backgroundColor: '#efedeb' }}>
    <WebView<object> ref={web} source={source} onMessage={onMessage}
      originWhitelist={['https://finkart.local', 'about:blank']}
      onShouldStartLoadWithRequest={request => request.url === 'about:blank' || request.url.startsWith('https://finkart.local/')}
      javaScriptCanOpenWindowsAutomatically={false} allowFileAccess={false}
      mixedContentMode="never" setSupportMultipleWindows={false}
      onError={() => Alert.alert('Could not open FinKart', 'Close and reopen the app to reload the bundled design.')}
    />
  </SafeAreaView>;
}
