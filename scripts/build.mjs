import { build } from 'esbuild';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'www');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'assets'), { recursive: true });
fs.mkdirSync(path.join(out, 'fonts'), { recursive: true });
function copyDir(src, dst) { for (const f of fs.readdirSync(src, { withFileTypes: true })) { const s = path.join(src, f.name), d = path.join(dst, f.name); if (f.isDirectory()) { fs.mkdirSync(d, { recursive: true }); copyDir(s, d); } else fs.copyFileSync(s, d); } }
copyDir(path.join(root, 'public'), out);
const nm = p => path.join(root, 'node_modules', p);
for (const [src, name] of [[nm('vazirmatn/fonts/webfonts/Vazirmatn-Regular.woff2'), 'Vazirmatn-Regular.woff2'], [nm('vazirmatn/fonts/webfonts/Vazirmatn-Bold.woff2'), 'Vazirmatn-Bold.woff2'], [nm('vazirmatn/fonts/webfonts/Vazirmatn-ExtraBold.woff2'), 'Vazirmatn-ExtraBold.woff2'], [nm('@fontsource/cinzel/files/cinzel-latin-700-normal.woff2'), 'cinzel-latin-700-normal.woff2'], [nm('@fontsource/cinzel/files/cinzel-latin-800-normal.woff2'), 'cinzel-latin-800-normal.woff2']]) {
  if (!fs.existsSync(src)) throw new Error('Missing font file: ' + src + ' (run npm ci first)');
  fs.copyFileSync(src, path.join(out, 'fonts', name));
}
const common = { bundle: true, minify: true, format: 'iife', target: ['es2020', 'chrome90'], legalComments: 'none', logLevel: 'warning', define: { 'process.env.NODE_ENV': '"production"' } };
await build({ ...common, entryPoints: [path.join(root, 'src/main.js')], outfile: path.join(out, 'assets/game.js') });
await build({ ...common, entryPoints: [path.join(root, 'src/engine/ai-worker.js')], outfile: path.join(out, 'assets/ai-worker.js') });
fs.writeFileSync(path.join(out, 'assets/build.json'), JSON.stringify({ built: new Date().toISOString() }));
const kb = f => (fs.statSync(path.join(out, f)).size / 1024).toFixed(0) + 'KB';
console.log(`web build OK  game.js ${kb('assets/game.js')}  ai-worker.js ${kb('assets/ai-worker.js')}`);
