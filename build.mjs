import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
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
await writeFile('dist/index.html', html);

for (const name of await readdir('assets')) {
  if (!name.endsWith('.b64')) continue;
  const text = await readFile(path.join('assets', name), 'utf8');
  const data = Buffer.from(text.replace(/\s+/g, ''), 'base64');
  await writeFile(path.join('dist/assets', name.slice(0, -4)), data);
}
console.log('build complete: dist/index.html (+ Vercel Analytics) + assets');
