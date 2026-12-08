import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
fs.mkdirSync(distDir, { recursive: true });

const result = await esbuild.build({
  entryPoints: [path.join(__dirname, 'client.js')],
  bundle: true,
  minify: true,
  format: 'iife',
  write: false,
  platform: 'browser',
  target: ['es2020']
});

const jsCode = result.outputFiles[0].text;
const template = fs.readFileSync(path.join(__dirname, 'template.html'), 'utf8');
const html = template.replace('<!-- INLINE_BUNDLE -->', () => `<script>\n${jsCode}\n</script>`);
const outPath = path.join(distDir, 'app.html');
fs.writeFileSync(outPath, html, 'utf8');
console.log(`Built ${outPath} (${Buffer.byteLength(html, 'utf8')} bytes)`);
