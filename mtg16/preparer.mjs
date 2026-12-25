import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', loader: { '.bin': 'base64' }, write: false, legalComments: 'none' });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
mkdirSync('www', { recursive: true });
writeFileSync('www/index.html', readFileSync('src/template.html', 'utf8').replace('/*JEU*/', () => js));
console.log('www/index.html prêt');
