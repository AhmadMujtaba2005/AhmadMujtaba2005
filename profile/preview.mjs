import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const readme = await readFile(new URL('README.md', root), 'utf8');

// One column per theme at GitHub's README width. Images are inlined so the file also opens on its own.
async function column(theme) {
  let html = readme.replace(/<source[^>]*>/g, '').replace(/<\/?picture>/g, '');
  for (const [, path] of readme.matchAll(/src="([^"]+)-light\.svg"/g)) {
    const svg = await readFile(new URL(`${path}-${theme}.svg`, root));
    html = html.replace(`src="${path}-light.svg"`, `src="data:image/svg+xml;base64,${svg.toString('base64')}"`);
  }
  return html;
}
const page = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Profile preview</title>
<style>body{margin:0;font:14px system-ui;background:#777}button{position:fixed;top:12px;right:12px;padding:8px 14px}
main{display:none;padding:24px 16px}body[data-t=light] #light,body[data-t=dark] #dark{display:block}
#light{background:#fff}#dark{background:#0d1117}.w{max-width:846px;margin:auto;line-height:1.5}p{margin:0 0 8px}img{max-width:100%;vertical-align:top;margin-bottom:6px}</style>
<body data-t="dark"><button onclick="document.body.dataset.t=document.body.dataset.t==='dark'?'light':'dark'">Light / dark</button>
<main id="dark"><div class="w">${await column('dark')}</div></main><main id="light"><div class="w">${await column('light')}</div></main>`;
await mkdir(new URL('profile/data/', root), { recursive: true });
await writeFile(new URL('profile/data/preview.html', root), page);
if (process.argv.includes('--build')) process.exit(0);
createServer((_, res) => res.setHeader('content-type', 'text/html; charset=utf-8').end(page))
  .listen(4173, '127.0.0.1', () => console.log('Preview: http://localhost:4173'));
