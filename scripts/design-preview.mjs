import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { Miniflare } from 'miniflare';

const mobile = process.argv.includes('--mobile');
const port = Number(process.env.PREVIEW_PORT || (mobile ? 4197 : 4191));
const previewDir = resolve('scripts/mobile-preview');
let mobileBundle;
if (mobile) {
  const { build } = await import('esbuild');
  const result = await build({
    entryPoints: [resolve(previewDir, 'entry.tsx')],
    bundle: true,
    write: false,
    jsx: 'automatic',
    define: {
      __DEV__: 'false',
      'process.env.NODE_ENV': '"production"',
      'process.env.EXPO_PUBLIC_API_BASE_URL': 'window.location.origin',
    },
    alias: {
      react: resolve('node_modules/react'),
      'react-native': 'react-native-web',
      'react-native-safe-area-context': resolve(previewDir, 'safe.ts'),
      'expo-camera': resolve(previewDir, 'camera.ts'),
      '@expo/ui/community/datetime-picker': resolve(previewDir, 'date.tsx'),
      '@react-native-async-storage/async-storage': resolve(previewDir, 'storage.ts'),
    },
  });
  mobileBundle = result.outputFiles[0].contents;
}
const root = resolve('site');
try { process.loadEnvFile('.env.rental-preview'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
const types = {
  '.css': 'text/css', '.html': 'text/html', '.mjs': 'application/javascript', '.js': 'application/javascript',
  '.png': 'image/png', '.svg': 'image/svg+xml',
};
const worker = new Miniflare({
  modules: true,
  d1Persist: process.env.PREVIEW_D1_PATH || undefined,
  scriptPath: 'worker/worker.js',
  compatibilityDate: '2026-08-06',
  d1Databases: ['DB'],
  bindings: {
    MOUNTAIN_VILLAGE_PIN: '1234',
    CANYONS_VILLAGE_PIN: '1234',
    ADMIN_TOKEN: process.env.RENTAL_PREVIEW_ADMIN_KEY || 'preview-admin',
  },
});

const db = await worker.getD1Database('DB');
if (!await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='inventory'").first()) {
  for (const path of [
    'worker/schema.sql',
    'worker/migrations/0002_shared_workflows.sql',
    'worker/migrations/0003_resorts_shops.sql',
    'worker/migrations/0006_pending_rental_checkout.sql',
    'worker/migrations/0007_remove_guest_age.sql',
    'worker/migrations/0008_inventory_acquisition.sql',
  ]) {
    const sql = (await readFile(path, 'utf8')).replace(/--[^\n]*/g, '');
    for (const statement of sql.match(/\s*(?:CREATE TRIGGER[\s\S]*?\nEND;|[^;]+;)/g) || []) {
      await db.prepare(statement.trim()).run();
    }
  }
  const sampleGear = [
    ['MV-SKI-001', 'Ski', 'mountain-village'],
    ['MV-BOARD-002', 'Snowboard', 'mountain-village'],
    ['CV-SKI-001', 'Ski', 'canyons-village'],
    ['CV-BOARD-002', 'Snowboard', 'canyons-village'],
  ];
  for (const row of sampleGear) {
    await db.prepare("INSERT INTO inventory (gear_id, gear_type, shop_id, status) VALUES (?, ?, ?, 'ACTIVE')").bind(...row).run();
  }
}

createServer(async (request, response) => {
  const localUrl = new URL(request.url, 'http://localhost');
  try {
    response.setHeader('Content-Security-Policy', "connect-src 'self'");
    if (mobile && localUrl.pathname === '/') {
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(await readFile(resolve(previewDir, 'index.html')));
      return;
    }
    if (mobile && localUrl.pathname === '/app.js') {
      response.writeHead(200, { 'content-type': types['.js'] }).end(mobileBundle);
      return;
    }
    if (localUrl.pathname === '/config.js') {
      response.writeHead(200, { 'content-type': types['.js'] });
      response.end('window.KRT_API_BASE = location.origin; window.KRT_API_FALLBACKS = [];');
      return;
    }
    if (localUrl.pathname.startsWith('/api/')) {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const result = await worker.dispatchFetch(localUrl.href, {
        method: request.method,
        headers: request.headers,
        body: chunks.length ? Buffer.concat(chunks) : undefined,
      });
      response.writeHead(result.status, Object.fromEntries(result.headers));
      response.end(Buffer.from(await result.arrayBuffer()));
      return;
    }
    const path = resolve(root, '.' + (localUrl.pathname === '/' ? '/index.html' : localUrl.pathname));
    if (!path.startsWith(root + sep)) {
      response.writeHead(404).end();
      return;
    }
    const body = await readFile(path);
    response.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' }).end(body);
  } catch (error) {
    if (error.code !== 'ENOENT') console.error(error);
    response.writeHead(error.code === 'ENOENT' ? 404 : 500).end();
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`Sample-data preview at http://127.0.0.1:${port} (both shop PINs: 1234)`);
});
