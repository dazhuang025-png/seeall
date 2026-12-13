import { mkdir, readdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import path from 'node:path';

await mkdir('dist/assets', { recursive: true });
await copyFile('index.html', 'dist/index.html');
for (const name of await readdir('assets')) {
  if (!name.endsWith('.b64')) continue;
  const text = await readFile(path.join('assets', name), 'utf8');
  const data = Buffer.from(text.replace(/\s+/g, ''), 'base64');
  await writeFile(path.join('dist/assets', name.slice(0, -4)), data);
}
console.log('build complete: dist/index.html + assets');
