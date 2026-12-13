import { mkdir, readdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import path from 'node:path';

await mkdir('dist/assets', { recursive: true });

// Inject Vercel Analytics at build time so daily space exports
// (which overwrite index.html) never drop it. The Muse space
// version does not carry this script; only the Vercel site does.
let html = await readFile('index.html', 'utf8');
const analytics = '<script defer src="/_vercel/insights/script.js"></script>';
if (!html.includes('/_vercel/insights/script.js')) {
  html = html.includes('</body>')
    ? html.replace('</body>', `${analytics}\n</body>`)
    : html + analytics;
}

// Guestbook frontend (留言板): injected the same way, for the same reason.
// The UI lives in guestbook.js/guestbook.css at the repo root and talks to
// /api/guestbook + /api/guestbook-admin (Vercel Functions in api/, logic in
// lib/). Daily sync overwrites only index.html/assets — never delete
// api/, lib/, guestbook.js or guestbook.css, or the guestbook disappears.
if (!html.includes('guestbook.css')) {
  const css = '<link rel="stylesheet" href="guestbook.css" />';
  html = html.includes('</head>') ? html.replace('</head>', `${css}\n</head>`) : css + html;
}
if (!html.includes('guestbook.js')) {
  const js = '<script defer src="guestbook.js"></script>';
  html = html.includes('</body>') ? html.replace('</body>', `${js}\n</body>`) : html + js;
}
// Reader fixes (返回键/回顶部/阅读位置/标题/✕): same injection pattern.
// reader-fix.js no-ops if the space export already carries the fix inline
// (window.__SEEALL_READER_FIX__), so daily sync can never double-apply it.
if (!html.includes('reader-fix.css')) {
  const css = '<link rel="stylesheet" href="reader-fix.css" />';
  html = html.includes('</head>') ? html.replace('</head>', `${css}\n</head>`) : css + html;
}
if (!html.includes('reader-fix.js')) {
  const js = '<script defer src="reader-fix.js"></script>';
  html = html.includes('</body>') ? html.replace('</body>', `${js}\n</body>`) : html + js;
}
await writeFile('dist/index.html', html);
await copyFile('guestbook.js', 'dist/guestbook.js');
await copyFile('guestbook.css', 'dist/guestbook.css');
await copyFile('reader-fix.js', 'dist/reader-fix.js');
await copyFile('reader-fix.css', 'dist/reader-fix.css');

for (const name of await readdir('assets')) {
  if (!name.endsWith('.b64')) continue;
  const text = await readFile(path.join('assets', name), 'utf8');
  const data = Buffer.from(text.replace(/\s+/g, ''), 'base64');
  await writeFile(path.join('dist/assets', name.slice(0, -4)), data);
}
console.log('build complete: dist/index.html (+ Vercel Analytics + guestbook) + assets');
