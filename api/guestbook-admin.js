import {
  configured, loadAll, saveMessage, loadBans, saveBans, checkAdminPassword,
} from '../lib/guestbook-core.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  if (!configured()) return res.status(503).json({ ok: false, error: '存储未开通' });
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  if (!checkAdminPassword(body.password)) return res.status(401).json({ ok: false, error: '密码不对' });

  const all = await loadAll();
  const action = body.action || 'list';
  if (action === 'list') {
    const order = { held: 0, published: 1, rejected: 2, deleted: 3 };
    const items = [...all].sort((a, b) => (order[a.status] - order[b.status]) || (a.createdAt < b.createdAt ? 1 : -1));
    return res.status(200).json({ ok: true, items });
  }
  if (action === 'export') return res.status(200).json({ ok: true, items: all });
  const target = all.find((m) => m.id === body.id);
  if (!target) return res.status(404).json({ ok: false, error: '找不到这条留言' });
  if (action === 'approve') target.status = 'published';
  else if (action === 'delete') target.status = 'deleted';
  else if (action === 'ban') {
    target.status = 'deleted';
    const bans = await loadBans();
    if (target.ipHash && !bans.ipHashes.includes(target.ipHash)) bans.ipHashes.push(target.ipHash);
    await saveBans(bans);
  } else return res.status(400).json({ ok: false, error: '未知操作' });
  await saveMessage(target);
  return res.status(200).json({ ok: true, item: target });
}
