// Per-article view counter (阅读量), shown on the site itself.
// Storage: private Vercel Blob, one JSON per article slug under
// views/<slug>.json — same Blob store as the guestbook, no new env vars.
// GET  /api/views          -> { ok, counts: { slug: n, ... } }
// POST /api/views { slug } -> increments, returns { ok, slug, count }
// Counts start from the day this ships (2026-12-25); earlier traffic
// only exists in Vercel Analytics and is not backfilled here, because
// most reading happened in the homepage reader (path "/"), which
// Analytics cannot attribute to individual articles.
import { put, list, get } from '@vercel/blob';

const PREFIX = 'views/';
const configured = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
const cleanSlug = (v) => {
  const id = String(v || '').trim().toLowerCase();
  return /^[a-z0-9][a-z0-9-]{0,63}$/.test(id) ? id : '';
};

async function readCount(slug) {
  try {
    const r = await get(`${PREFIX}${slug}.json`, { access: 'private', useCache: false });
    if (!r) return 0;
    const text = r.stream ? await new Response(r.stream).text()
      : (typeof r.text === 'function' ? await r.text() : '');
    const data = JSON.parse(text || '{}');
    return Number.isFinite(data.count) ? data.count : 0;
  } catch {
    return 0;
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!configured()) return res.status(503).json({ ok: false, error: '存储未开通' });

  if (req.method === 'GET') {
    const counts = {};
    try {
      let cursor;
      do {
        const page = await list({ prefix: PREFIX, limit: 1000, cursor });
        for (const b of page.blobs) {
          const slug = cleanSlug(b.pathname.slice(PREFIX.length).replace(/\.json$/, ''));
          if (slug) counts[slug] = await readCount(slug);
        }
        cursor = page.hasMore ? page.cursor : undefined;
      } while (cursor);
    } catch { /* return whatever we have */ }
    return res.status(200).json({ ok: true, counts });
  }

  if (req.method === 'POST') {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const slug = cleanSlug(body.slug);
    if (!slug) return res.status(400).json({ ok: false, error: 'slug 不对' });
    // Read-modify-write: fine at this site's traffic; two readers in the
    // same instant may occasionally count as one.
    const count = (await readCount(slug)) + 1;
    await put(`${PREFIX}${slug}.json`,
      JSON.stringify({ slug, count, updatedAt: new Date().toISOString() }),
      { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json' });
    return res.status(200).json({ ok: true, slug, count });
  }

  return res.status(405).json({ ok: false, error: 'method' });
}
