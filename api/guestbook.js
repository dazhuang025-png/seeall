import crypto from 'node:crypto';
import {
  SEED_MESSAGES, enabled, configured, ipHash, issueToken, tokenAge,
  loadAll, saveMessage, loadBans, scoreMessage, disposition, notifyHeld, publicView, cleanArticleId,
} from '../lib/guestbook-core.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') {
    const articleId = cleanArticleId(req.query?.article
      || new URL(req.url || '/', 'http://x').searchParams.get('article'));
    let messages = articleId ? [] : [...SEED_MESSAGES];
    if (configured()) {
      try {
        const all = await loadAll();
        const published = all.filter((m) => m.status === 'published'
          && (!articleId || (m.articleId || '') === articleId));
        messages = articleId ? published : [...published, ...SEED_MESSAGES];
      } catch { /* fall back to seeds */ }
    }
    return res.status(200).json({
      ok: true, enabled: enabled(), configured: configured(),
      token: issueToken(), messages: messages.slice(0, 100).map(publicView),
    });
  }
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'method' });
  if (!enabled()) return res.status(403).json({ ok: false, error: '留言板暂时关闭，只读展示中。' });
  if (!configured()) return res.status(503).json({ ok: false, error: '留言板正在开通中，稍后再来。' });

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  // honeypot: real visitors never fill this
  if (body.website) return res.status(200).json({ ok: true, status: 'published' });

  const name = String(body.name || '').trim().slice(0, 30);
  const content = String(body.content || '').trim().slice(0, 500);
  const email = String(body.email || '').trim().slice(0, 80);
  const articleId = cleanArticleId(body.articleId);
  const articleTitle = articleId ? String(body.articleTitle || '').trim().slice(0, 80) : '';
  if (!name || !content) return res.status(400).json({ ok: false, error: '昵称和留言都要填哦。' });
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return res.status(400).json({ ok: false, error: '邮箱格式好像不对，可以不填。' });
  }

  const hash = ipHash(req);
  const [all, bans] = await Promise.all([loadAll(), loadBans()]);
  if (bans.ipHashes.includes(hash) || bans.names.includes(name)) {
    return res.status(200).json({ ok: true, status: 'held' });
  }
  const now = Date.now();
  const mine = all.filter((m) => m.ipHash === hash);
  const inWindow = (ms) => mine.filter((m) => now - Date.parse(m.createdAt) < ms).length;
  if (inWindow(60_000) >= 1 || inWindow(3_600_000) >= 5 || inWindow(86_400_000) >= 20) {
    return res.status(429).json({ ok: false, error: '留言太频繁啦，歇一会儿再来。' });
  }
  const todayCount = all.filter((m) => now - Date.parse(m.createdAt) < 86_400_000).length;

  const { score, hits, contentHash } = scoreMessage({ name, content }, all.slice(0, 50));
  let finalScore = score;
  const age = tokenAge(body.token);
  if (age >= 0 && age < 3000) { finalScore += 4; hits.push('填写过快'); }
  else if (age < 0) { finalScore += 3; hits.push('无表单令牌'); }
  let status = disposition(finalScore);
  if (todayCount >= 100 && status === 'published') { status = 'held'; hits.push('全站当日量大，暂扣'); }

  const m = {
    id: `${now.toString(36)}-${crypto.randomBytes(4).toString('hex')}`,
    name, content, email, articleId, articleTitle, status, score: finalScore, hits, contentHash,
    ipHash: hash, createdAt: new Date(now).toISOString(),
  };
  await saveMessage(m);
  if (status === 'held') await notifyHeld(m);
  return res.status(200).json({
    ok: true,
    status: status === 'rejected' ? 'held' : status, // don't teach spammers the rules
    message: status === 'published' ? publicView(m) : undefined,
  });
}
