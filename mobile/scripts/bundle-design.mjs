import { build } from '../../frontend/node_modules/vite/dist/node/index.js';
import fs from 'node:fs/promises';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '../../frontend');
const result = await build({
  root, configFile: path.join(root, 'vite.config.js'), mode: 'android',
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    write: false, assetsInlineLimit: 5000000, cssCodeSplit: false, minify: true,
    lib: { entry: path.join(root, 'src/main.jsx'), name: 'FinKartDesign', formats: ['iife'] },
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
const outputs = result.output || result[0].output;
const js = outputs.find(file => file.type === 'chunk').code;
const css = outputs.filter(file => file.fileName.endsWith('.css')).map(file => file.source).join('\n');
// Wave snapshots use an empty same-origin iframe and read embedded data fonts.
// API requests continue to use the native bridge.
const html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; script-src &apos;unsafe-inline&apos;; style-src &apos;unsafe-inline&apos;; img-src data:; font-src data:; connect-src data:; frame-src &apos;self&apos; about:; base-uri &apos;none&apos;; form-action &apos;none&apos;"><meta name="viewport" content="width=device-width, initial-scale=1"><style>' + css + '</style></head><body><div id="root"></div><script>__FINKART_BOOTSTRAP__</script><script>' + js.replaceAll('</script', '<\\/script') + '</script></body></html>';
await fs.writeFile(path.resolve(import.meta.dirname,'../src/designHtml.ts'), 'export default ' + JSON.stringify(html) + ';\n');
console.log('Bundled shared design into the Android app (' + Math.round(html.length / 1024) + ' KB).');
