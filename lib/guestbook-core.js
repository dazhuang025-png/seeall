// Guestbook core: storage (private Vercel Blob, one JSON per message),
// Chinese spam scoring, three-tier disposition. No secrets in code:
// BLOB_READ_WRITE_TOKEN / GUESTBOOK_SECRET / GUESTBOOK_ADMIN_HASH /
// GUESTBOOK_ENABLED / RESEND_API_KEY(optional) / GUESTBOOK_NOTIFY_EMAIL(optional)
// come from Vercel env vars. See README.md.
import { put, list, get } from '@vercel/blob';
import crypto from 'node:crypto';

const PREFIX = 'guestbook/messages/';
const BANS_PATH = 'guestbook/bans.json';

// Optional opening messages shown even before anyone posts.
// Keep them clearly labelled (role) so they never pose as visitors.
// Example:
// { id: 'seed-1', name: '站长', role: '站长', content: '……',
//   createdAt: '2026-12-13T00:00:00.000Z', status: 'published', seed: true }
export const SEED_MESSAGES = [];

const secret = () => process.env.GUESTBOOK_SECRET || 'dev-only-secret';
export const enabled = () => process.env.GUESTBOOK_ENABLED !== '0';
export const configured = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);

export function ipHash(req) {
  const xff = (req.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
  const ip = req.headers['x-real-ip'] || xff[xff.length - 1] || req.socket?.remoteAddress || 'unknown';
  return crypto.createHmac('sha256', secret()).update(ip).digest('hex').slice(0, 32);
}

export function issueToken() {
  const ts = Date.now().toString(36);
  const sig = crypto.createHmac('sha256', secret()).update(ts).digest('hex').slice(0, 24);
  return `${ts}.${sig}`;
}

// returns age in ms, or -1 if invalid
export function tokenAge(token) {
  if (!token || typeof token !== 'string') return -1;
  const [ts, sig] = token.split('.');
  if (!ts || !sig) return -1;
  const expect = crypto.createHmac('sha256', secret()).update(ts).digest('hex').slice(0, 24);
  if (!crypto.timingSafeEqual(Buffer.from(sig.padEnd(24, '0').slice(0, 24)), Buffer.from(expect))) return -1;
  return Date.now() - parseInt(ts, 36);
}

async function readJson(pathname) {
  try {
    const r = await get(pathname, { access: 'private', useCache: false });
    if (!r) return null;
    if (r.stream) return JSON.parse(await new Response(r.stream).text());
    if (typeof r.text === 'function') return JSON.parse(await r.text());
    return null;
  } catch {
    return null;
  }
}

export async function loadAll() {
  const out = [];
  let cursor;
  do {
    const page = await list({ prefix: PREFIX, limit: 1000, cursor });
    for (const b of page.blobs) {
      const m = await readJson(b.pathname);
      if (m) out.push(m);
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  out.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  return out;
}

export async function saveMessage(m) {
  await put(`${PREFIX}${m.id}.json`, JSON.stringify(m), {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json',
  });
}

export async function loadBans() {
  return (await readJson(BANS_PATH)) || { ipHashes: [], names: [] };
}
export async function saveBans(bans) {
  await put(BANS_PATH, JSON.stringify(bans), {
    access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json',
  });
}

// ---- spam scoring (Chinese guestbook patterns) ----
const AD_WORDS = [
  ['博彩', 4], ['彩票', 3], ['刷单', 4], ['兼职日结', 4], ['日结', 3], ['代开发票', 4],
  ['贷款', 3], ['催收', 3], ['seo', 3], ['推广', 2], ['加群', 3], ['代理加盟', 4],
  ['加盟', 2], ['炒币', 4], ['加密货币', 3], ['色情', 4], ['约炮', 4], ['药品代购', 4],
  ['伟哥', 4], ['casino', 4], ['viagra', 4], ['crypto', 3], ['giveaway', 3],
  ['赚钱', 2], ['月入', 3], ['免费领取', 3], ['点击链接', 3], ['优惠券', 2],
];
const CONTACT_PATTERNS = [
  [/1[3-9]\d{9}/, '手机号'],
  [/(微信|薇信|威信|v信|加v|vx|wechat)\s*[:：]?\s*[a-z0-9_-]{4,}/i, '微信号'],
  [/(qq|扣扣)\s*[:：]?\s*\d{5,}/i, 'QQ号'],
  [/加(我)?(微信|薇信|v信)/i, '加微信'],
];
const HARD_WORDS = ['毒品', '冰毒', '枪支', '代孕', '洗钱', '办证', '刻章'];

export function scoreMessage({ name, content }, recent) {
  const text = `${name}\n${content}`;
  const lower = text.toLowerCase();
  let score = 0;
  const hits = [];
  const urls = content.match(/https?:\/\/[^\s]+|www\.[^\s]+|[a-z0-9-]+\.(com|cn|net|org|io|xyz|top|vip|cc|me)\b[^\s]*/gi) || [];
  if (urls.length >= 2) { score += 7; hits.push('多个链接'); }
  else if (urls.length === 1) { score += 3; hits.push('含链接'); }
  if (/(t\.cn|bit\.ly|tinyurl|dwz\.cn|suo\.im)/i.test(content)) { score += 2; hits.push('短链接'); }
  for (const [re, label] of CONTACT_PATTERNS) {
    if (re.test(text)) { score += 3; hits.push(label); }
  }
  for (const [w, pts] of AD_WORDS) {
    if (lower.includes(w)) { score += pts; hits.push(`广告词:${w}`); }
  }
  for (const w of HARD_WORDS) {
    if (text.includes(w)) { score += 10; hits.push(`违禁词:${w}`); }
  }
  if (/https?:\/\/|www\./i.test(name) || /^\d{6,}$/.test(name.trim())) { score += 2; hits.push('昵称可疑'); }
  if (content.trim().length < 2) { score += 1; hits.push('内容过短'); }
  if (/(.)\1{9,}/.test(content)) { score += 2; hits.push('重复字符刷屏'); }
  const hash = crypto.createHash('sha256').update(content.trim()).digest('hex');
  if (recent.some((m) => m.contentHash === hash)) { score += 4; hits.push('与近期留言重复'); }
  return { score, hits, contentHash: hash };
}

export function disposition(score) {
  if (score >= 7) return 'rejected';
  if (score >= 3) return 'held';
  return 'published';
}

export async function notifyHeld(m) {
  const key = process.env.RESEND_API_KEY;
  const to = process.env.GUESTBOOK_NOTIFY_EMAIL;
  if (!key || !to) return;
  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.GUESTBOOK_MAIL_FROM || 'onboarding@resend.dev',
        to: [to],
        subject: `${process.env.GUESTBOOK_SITE_NAME || '留言板'}：有一条留言被自动扣下待审`,
        text: `昵称：${m.name}\n内容：${m.content}\n命中规则：${(m.hits || []).join('、')}\n\n到 ${process.env.GUESTBOOK_ADMIN_URL || '留言板后台'} 输入后台密码即可通过或删除。`,
      }),
    });
  } catch { /* email is best-effort */ }
}

export function checkAdminPassword(pw) {
  const stored = process.env.GUESTBOOK_ADMIN_HASH || '';
  const [salt, hash] = stored.split(':');
  if (!salt || !hash || !pw) return false;
  const calc = crypto.createHash('sha256').update(salt + pw).digest('hex');
  return crypto.timingSafeEqual(Buffer.from(calc), Buffer.from(hash));
}

export const publicView = (m) => ({
  id: m.id, name: m.name, role: m.role || '', content: m.content,
  createdAt: m.createdAt, seed: Boolean(m.seed),
  articleId: m.articleId || '', articleTitle: m.articleTitle || '',
});

// Per-article comments: articleId is the article slug (e.g. 'data-centre-water').
// Empty articleId = site-wide wall. Old messages without the field are site-wide.
export const cleanArticleId = (v) => {
  const id = String(v || '').trim().toLowerCase();
  return /^[a-z0-9][a-z0-9-]{0,63}$/.test(id) ? id : '';
};
