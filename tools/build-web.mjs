// Copia a aplicação web para dist/, que é o que a app de Windows (Tauri) leva lá dentro.
// Junta também a biblioteca do PowerPoint (PptxGenJS), para exportar sem ligação.
//
//   npm run build:web
//
// A versão web (GitHub Pages) não precisa deste passo: é servida diretamente da raiz.

import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');

const FILES = [
  'index.html',
  'preview.html',
  'random.html',
  'style.css',
  'play.css',
  'manifest.webmanifest',
  'sw.js',
  'banco/base.js',
];
const FOLDERS = ['js', 'icons'];

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

for (const file of FILES) {
  mkdirSync(dirname(join(dist, file)), { recursive: true });
  cpSync(join(root, file), join(dist, file));
}
for (const folder of FOLDERS) {
  cpSync(join(root, folder), join(dist, folder), { recursive: true });
}

const pptx = join(root, 'node_modules', 'pptxgenjs', 'dist', 'pptxgen.bundle.js');
if (!existsSync(pptx)) {
  console.error('Falta o PptxGenJS em node_modules. Corre primeiro: npm install');
  process.exit(1);
}
mkdirSync(join(dist, 'vendor'), { recursive: true });
cpSync(pptx, join(dist, 'vendor', 'pptxgen.bundle.js'));

console.log(`Aplicação web copiada para ${dist}`);
