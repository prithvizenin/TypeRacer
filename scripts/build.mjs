// Production build: bundle JS+Three.js into one minified file with a content
// hash in the filename (immutable caching), copy static assets to dist/.
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'dist');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const result = await esbuild.build({
  entryPoints: [path.join(root, 'src/main.js')],
  bundle: true,
  minify: true,
  format: 'esm',
  target: ['es2022'],
  outfile: path.join(out, 'app.js'),
  logLevel: 'info',
});
const js = fs.readFileSync(path.join(out, 'app.js'), 'utf8');
const hash = crypto.createHash('sha256').update(js).digest('hex').slice(0, 10);
fs.renameSync(path.join(out, 'app.js'), path.join(out, `app.${hash}.js`));

// styles + index.html (script src swapped to the hashed bundle)
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
const cssHash = crypto.createHash('sha256').update(css).digest('hex').slice(0, 10);
fs.writeFileSync(path.join(out, `styles.${cssHash}.css`), css);
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
html = html.replace(/<link rel="stylesheet" href="styles\.css[^"]*" \/>/, `<link rel="stylesheet" href="styles.${cssHash}.css" />`);
html = html.replace(/<script type="module" src="src\/main\.js[^"]*"><\/script>/, `<script type="module" src="app.${hash}.js"></script>`);
fs.writeFileSync(path.join(out, 'index.html'), html);

// static extras (favicon, self-hosted fonts, Pages headers) copied verbatim
for (const f of ['favicon.svg', '_headers']) {
  const src = path.join(root, f);
  if (fs.existsSync(src)) fs.copyFileSync(src, path.join(out, f));
}
const fontsDir = path.join(root, 'fonts');
if (fs.existsSync(fontsDir)) {
  fs.mkdirSync(path.join(out, 'fonts'), { recursive: true });
  for (const f of fs.readdirSync(fontsDir)) fs.copyFileSync(path.join(fontsDir, f), path.join(out, 'fonts', f));
}

// No manifest.json: it was internal build metadata leaking hashed filenames;
// Pages serves the hashed assets directly. (Add a real PWA manifest later if wanted.)
console.log('built', { js: `app.${hash}.js`, css: `styles.${cssHash}.css` });
