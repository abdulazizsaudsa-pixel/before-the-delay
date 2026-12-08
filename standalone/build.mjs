// Builds a single self-contained HTML file (dist-standalone/index.html) of the whole app:
// hash-based navigation, all JS and CSS inlined. Used for embedded viewers that accept one HTML file.
import { build } from 'esbuild';
import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = path.join(root, 'dist-standalone');
mkdirSync(out, { recursive: true });

execSync(`npx tailwindcss -c tailwind.config.ts -i src/app/globals.css -o ${out}/app.css --minify`, { cwd: root, stdio: 'inherit' });

await build({
  entryPoints: [path.join(root, 'standalone/entry.tsx')],
  bundle: true, minify: true, format: 'iife', target: 'es2020', jsx: 'automatic',
  outfile: path.join(out, 'app.js'), tsconfig: path.join(root, 'tsconfig.json'),
  alias: { 'next/link': path.join(root, 'standalone/shims/link.tsx'), 'next/navigation': path.join(root, 'standalone/shims/navigation.ts') },
  define: { 'process.env.NODE_ENV': '"production"', 'process.env.STATIC_EXPORT': '""' },
  logLevel: 'warning', logOverride: { 'unsupported-directive': 'silent' },
});

// Tailwind output + the graph library's stylesheet, inlined together
const flowCss = readFileSync(path.join(root, 'node_modules/@xyflow/react/dist/style.css'), 'utf8');
const css = readFileSync(path.join(out, 'app.css'), 'utf8') + flowCss;
const js = readFileSync(path.join(out, 'app.js'), 'utf8').replace(/<\/script/gi, '<\\/script');
const html = `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Before The Delay</title>
<meta name="claude:search" content="A bilingual (English and Arabic) railway project-controls application using fictional data: CPM scheduling engine, editable schedule and Gantt, readiness and constraint register, dependency network, early warnings, delay simulator, recovery action planning and a weekly management report. Navy navigation with light content surfaces and blue accents. Resembles a Primavera-style project controls dashboard.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500&display=swap">
<style>:root{--font-sans:'IBM Plex Sans Arabic';--font-mono:'IBM Plex Mono'}${css}</style>
</head><body class="font-sans">
<div id="root"><p style="padding:40px;color:#94a3b8;font:14px system-ui">Loading Before The Delay…</p></div>
<script>${js}</script>
</body></html>`;
writeFileSync(path.join(out, 'index.html'), html);
console.log('Wrote', path.join(out, 'index.html'), (html.length / 1024).toFixed(0) + ' KB');
