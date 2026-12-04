const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const compile = file => ts.transpileModule(fs.readFileSync(path.join(__dirname, file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
const release = { packageName: 'com.budget.app.expo', versionName: '1.0.3', versionCode: 4, apkUrl: `https://bffxvyxlvfwoimnvautg.supabase.co/storage/v1/object/public/android-previews/${'a'.repeat(64)}/FinKart-Preview.apk` };
const tick = () => new Promise(setImmediate);
// Native primitives and the hook scheduler are adapters; the real checker and
// prompt are evaluated so tests cover the rendered versions and button behavior.
function harness() {
  let cursor = 0, effects = [], listener;
  const slots = [], opened = [];
  const app = { ready: true, locked: false };
  const state = { currentState: 'active', addEventListener: (_event, fn) => { listener = fn; return { remove() {} }; } };
  const same = (a,b) => a && b && a.length === b.length && a.every((v,i) => Object.is(v,b[i]));
  const hooks = {
    useRef: value => { const i = cursor++; return slots[i] ?? (slots[i] = { current: value }); },
    useState: init => { const i = cursor++; if (!(i in slots)) slots[i] = typeof init === 'function' ? init() : init; return [slots[i], value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value; }]; },
    useEffect: (fn,deps) => { const i = cursor++; if (!same(slots[i],deps)) { slots[i] = deps; effects.push(fn); } },
  };
  const service = {};
  vm.runInNewContext(compile('../src/lib/appUpdates.ts'), { exports: service, URL, fetch, AbortSignal });
  service.readPublishedRelease = async () => release;
  const linking = { fail: false, openURL: async url => { opened.push(url); if (linking.fail) throw new Error('No browser'); } };
  const mocks = {
    react: hooks, 'react/jsx-runtime': { jsx: (type,props) => ({ type,props }), jsxs: (type,props) => ({ type,props }) },
    'react-native': { AppState: state, Platform: { OS: 'android' }, StyleSheet: { create: value => value }, ...Object.fromEntries(['ActivityIndicator','Modal','Pressable','ScrollView','Text','View'].map(k => [k,k])) },
    'expo-application': { nativeBuildVersion: '3', nativeApplicationVersion: '1.0.2', applicationId: release.packageName },
    'expo-linking': linking, '@expo/vector-icons': { Ionicons: 'Icon' },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 24, bottom: 20, left: 0, right: 0 }) },
    '../lib/state': { useApp: () => app }, '../lib/appUpdates': service,
    './ui': { useColors: () => ({ card: '#fff', bg: '#eee', text: '#111', muted: '#777' }) },
  };
  const module = { exports: {} };
  vm.runInNewContext(compile('../src/components/AppUpdatePrompt.tsx'), { module, exports: module.exports, require: name => { if (!(name in mocks)) throw new Error(name); return mocks[name]; } });
  const render = () => { cursor = 0; effects = []; const tree = module.exports.default(); effects.forEach(fn => fn()); return tree; };
  const nodes = tree => { if (!tree || typeof tree !== 'object') return []; return [tree,...[tree.props?.children].flat().flatMap(nodes)]; };
  const text = tree => { if (typeof tree === 'string' || typeof tree === 'number') return String(tree); if (!tree || typeof tree !== 'object') return ''; return [tree?.props?.children].flat().map(text).join(''); };
  const button = (tree,label) => nodes(tree).find(node => node.type === 'Pressable' && text(node) === label);
  return { render, text, button, app, opened, linking, activate: value => { state.currentState = value; listener(value); } };
}

test('popup displays installed and available versions and Later dismisses it', async () => {
  const h = harness(); h.render(); await tick();
  let tree = h.render();
  assert.equal(tree.props.visible, true);
  assert.match(h.text(tree), /Installedv1.0.2/);
  assert.match(h.text(tree), /Availablev1.0.3/);
  h.button(tree, 'Later').props.onPress();
  tree = h.render();
  assert.equal(tree.props.visible, false);
  assert.equal(h.opened.length, 0);
});
test('popup hides while fingerprint locked or backgrounded', async () => {
  const h = harness(); h.render(); await tick();
  h.app.locked = true; assert.equal(h.render().props.visible, false);
  h.app.locked = false; h.activate('background'); assert.equal(h.render().props.visible, false);
  h.activate('active'); await tick(); assert.equal(h.render().props.visible, true);
});
test('download errors keep the popup, retries work, and double taps open one link', async () => {
  const h = harness(); h.render(); await tick();
  h.linking.fail = true;
  let tree = h.render();
  const update = h.button(tree, 'Update now').props.onPress;
  update(); update(); await tick();
  tree = h.render();
  assert.equal(h.opened.length, 1);
  assert.equal(tree.props.visible, true);
  assert.match(h.text(tree), /Could not open the download/);
  h.linking.fail = false;
  h.button(tree, 'Update now').props.onPress(); await tick();
  assert.equal(h.render().props.visible, false);
  assert.deepEqual(h.opened, [release.apkUrl, release.apkUrl]);
});
