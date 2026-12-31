import { mkdir, readdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import path from 'node:path';

const SITE = 'https://seeall.bbroot.com';

await mkdir('dist/assets', { recursive: true });

// Inject Vercel Analytics at build time so daily space exports
// (which overwrite index.html) never drop it. The Muse space
// version does not carry this script; only the Vercel site does.
let html = await readFile('index.html', 'utf8');
// Source-attribution correction (2026-12-14, 坏坏 audit Issue #2):
// 21,196 km is the National Cultural Heritage Administration's 2012
// survey figure, not Britannica's. Daily sync overwrites index.html
// from the space export, so re-apply the correction at build time
// until the space version carries it too; no-op once it does.
html = html.replace(
  '<li>Britannica，<a href="https://www.britannica.com/place/Shanhaiguan" target="_blank" rel="noopener">Great Wall of China</a>（历代总长约21,196公里、明长城约8,850公里、天然屏障约四分之一）</li>',
  '<li>国家文物局2012年长城资源调查成果（《光明日报》报道，国家文物局网站转载），<a href="http://www.ncha.gov.cn/art/2012/6/6/art_722_107225.html" target="_blank" rel="noopener">我国首次公布历代长城数据</a>（历代长城总长度21,196.18公里）</li>\n        <li>Britannica，<a href="https://www.britannica.com/place/Shanhaiguan" target="_blank" rel="noopener">Great Wall of China</a>（明长城约8,850公里、天然屏障约四分之一）</li>'
);
const sourceHtml = html;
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
// Jianjian （见见）: homepage companion in the bottom-right corner
// (2026-12-15, 木芽素材、木木接入、主编拍板 A 版）. Injected the same
// way as guestbook/reader-fix so the daily sync (index.html/assets
// only) can never drop it. Media lives in jianjian/ as .b64 text
// (same trick as assets/) and is decoded into dist/jianjian/ below.
// Homepage only: standalone article pages never carry it.
if (!html.includes('jianjian.css')) {
  const css = '<link rel="stylesheet" href="jianjian.css" />';
  html = html.includes('</head>') ? html.replace('</head>', `${css}\n</head>`) : css + html;
}
if (!html.includes('jianjian.js')) {
  const js = '<script defer src="jianjian.js"></script>';
  html = html.includes('</body>') ? html.replace('</body>', `${js}\n</body>`) : html + js;
}
// Per-article view counts （阅读量， 2026-12-25): same injection pattern.
// views.js renders counts on the cards/reader and reports opens to
// /api/views (Blob-backed, see api/views.js). Daily sync must never
// delete views.js or api/views.js, or the displayed counts vanish.
// This is separate from Vercel Analytics above, which only feeds the
// Vercel dashboard and shows nothing on the page.
if (!html.includes('views.js')) {
  const js = '<script defer src="views.js"></script>';
  html = html.includes('</body>') ? html.replace('</body>', `${js}\n</body>`) : html + js;
}

/* ------------------------------------------------------------------ */
/* Per-article standalone pages + SEO meta (2026-12-14, absorbing     */
/* 坏坏's review: a daily publication needs linkable issues).         */
/*                                                                    */
/* Everything is generated from index.html at build time, so the     */
/* daily sync (which overwrites only index.html/assets) keeps        */
/* working untouched: a new article in the list automatically gets   */
/* /articles/<slug>/, canonical/OG/JSON-LD, and a sitemap entry.     */
/* The old /#<slug> links keep working on the homepage reader.       */
/* ------------------------------------------------------------------ */

const esc = (s) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');
const stripTags = (s) => String(s ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const decode = (s) => String(s ?? '')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'");

// Article catalogue from the list cards (newest first, as listed).
const articles = [];
{
  const cardRe = /<(section|article)\b[^>]*\bdata-article="([^"]+)"[^>]*\bdata-issue="([^"]*)"[^>]*\bdata-date="([^"]*)"[^>]*>/g;
  let m;
  while ((m = cardRe.exec(sourceHtml)) !== null) {
    const [, tag, slug, issue, date] = m;
    if (articles.some((a) => a.slug === slug)) continue;
    // Bound the slice to this card only, or byline/image bleed in
    // from the next card (CSS-cover articles have no <img>).
    const close = sourceHtml.indexOf(`</${tag}>`, m.index);
    const slice = sourceHtml.slice(m.index, close > m.index ? close : m.index + 4000);
    const title = decode(stripTags((slice.match(/class="title-btn"[^>]*>([\s\S]*?)<\/button>/) || [])[1] || slug));
    const excerpt = decode(stripTags((slice.match(/<p class="excerpt">([\s\S]*?)<\/p>/) || [])[1] || ''));
    const cat = decode(stripTags((slice.match(/<span class="cat">([\s\S]*?)<\/span>/) || [])[1] || ''));
    const byline = decode(stripTags((slice.match(/<span class="byline">([\s\S]*?)<\/span>/) || [])[1] || ''));
    const img = (slice.match(/<img[^>]+src="([^"]+)"/) || [])[1] || '';
    const isoDate = (date.match(/(\d{4})\.(\d{2})\.(\d{2})/) || []).slice(1).join('-');
    articles.push({ slug, issue, date, isoDate, title, excerpt, cat, byline, img });
  }
}

// Homepage SEO meta (canonical / description / OG / JSON-LD).
if (!html.includes('rel="canonical"')) {
  const desc = '见外 · 见外，才能见内。每天一篇跳出信息茧房的长文：一个冷门而动人的历史切片，一次跨学科的新发现，或一个换个角度看世界的具体概念。事实逐项核对原始来源，文末附出处链接。';
  const cover = articles[0];
  const coverImg = cover && cover.img ? `${SITE}/${cover.img.replace(/^\//, '')}` : '';
  const meta = [
    `<meta name="description" content="${esc(desc)}" />`,
    `<link rel="canonical" href="${SITE}/" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="见外" />`,
    `<meta property="og:title" content="见外 · 见外，才能见内" />`,
    `<meta property="og:description" content="${esc(desc)}" />`,
    `<meta property="og:url" content="${SITE}/" />`,
    coverImg ? `<meta property="og:image" content="${esc(coverImg)}" />` : '',
    `<meta name="twitter:card" content="${coverImg ? 'summary_large_image' : 'summary'}" />`,
    `<script type="application/ld+json">${JSON.stringify({
      '@context': 'https://schema.org', '@type': 'WebSite',
      name: '见外', url: `${SITE}/`, description: desc,
      publisher: { '@type': 'Organization', name: '柏拉那工作室' },
    })}</script>`,
  ].filter(Boolean).join('\n');
  html = html.replace('</head>', `${meta}\n</head>`);
}

await writeFile('dist/index.html', html);
await copyFile('guestbook.js', 'dist/guestbook.js');
await copyFile('guestbook.css', 'dist/guestbook.css');
await copyFile('reader-fix.js', 'dist/reader-fix.js');
await copyFile('reader-fix.css', 'dist/reader-fix.css');
await copyFile('views.js', 'dist/views.js');
await copyFile('jianjian.js', 'dist/jianjian.js');
await copyFile('jianjian.css', 'dist/jianjian.css');
// Site-verification files (WeChat appeal 2026-12-31, etc.): any .txt at
// the repo root must be served from the site root, so copy it into dist/.
for (const name of await readdir('.')) {
  if (name.endsWith('.txt')) await copyFile(name, path.join('dist', name));
}
await mkdir('dist/jianjian', { recursive: true });
for (const name of await readdir('jianjian')) {
  if (!name.endsWith('.b64')) continue;
  const text = await readFile(path.join('jianjian', name), 'utf8');
  const data = Buffer.from(text.replace(/\s+/g, ''), 'base64');
  await writeFile(path.join('dist/jianjian', name.slice(0, -4)), data);
}

for (const name of await readdir('assets')) {
  if (!name.endsWith('.b64')) continue;
  const text = await readFile(path.join('assets', name), 'utf8');
  const data = Buffer.from(text.replace(/\s+/g, ''), 'base64');
  await writeFile(path.join('dist/assets', name.slice(0, -4)), data);
}

/* ---- standalone article pages ---- */
const styleBlock = (sourceHtml.match(/<style>[\s\S]*?<\/style>/) || [''])[0];
const fontLinks = (sourceHtml.match(/<link rel="preconnect"[^>]*>\s*<link rel="preconnect"[^>]*>\s*<link href="https:\/\/fonts\.googleapis\.com[^>]*>/) || [''])[0];

const standaloneCss = `<style>
  /* Standalone article page overrides (build-generated). */
  body.standalone{background:var(--bg)}
  .standalone-head{max-width:780px;margin:0 auto;padding:22px 4px 14px;display:flex;align-items:baseline;justify-content:space-between;gap:16px}
  .standalone-head a{text-decoration:none;color:var(--ink)}
  .standalone-head .wordmark{font-family:var(--serif);font-weight:900;font-size:26px;letter-spacing:.08em}
  .standalone-head .wordmark em{font-style:normal;color:var(--accent)}
  .standalone-head .sh-meta{font-size:12.5px;color:var(--ink-3);letter-spacing:.04em}
  .view-article.standalone{position:static;overflow:visible;background:transparent;padding:0 20px 56px}
  .reader-bar a.reader-back,.reader-bar a.reader-close{text-decoration:none;color:inherit;display:inline-flex;align-items:center;justify-content:center}
  .next-nav a{min-height:56px;padding:14px 2px;text-align:left;font-size:12.5px;color:var(--ink-3);text-decoration:none;display:block}
  .next-nav a .nav-issue{font-family:var(--mono);font-size:11.5px}
  .next-nav a b{display:block;font-family:var(--serif);font-size:16.5px;line-height:1.5;color:var(--ink);margin-top:5px;transition:color .2s ease}
  .next-nav a:hover b{color:var(--accent-ink)}
  .next-nav a.nav-next{text-align:right}
  .standalone-foot{max-width:780px;margin:0 auto;padding:0 4px 48px;display:flex;flex-wrap:wrap;gap:10px 24px;align-items:baseline;font-size:13px;color:var(--ink-2)}
  .standalone-foot a{color:inherit}
  @media (max-width:720px){
    .standalone-head{padding:16px 20px 10px}
    .view-article.standalone{padding:0 0 40px}
    .standalone-foot{padding:0 20px 40px}
  }
</style>`;

// Small reader script for standalone pages: font size, night mode,
// back-to-top, plus the two in-article interactives that normally
// live in index.html's script (Cod Wars chart, olo swatch).
const standaloneScript = `<script>
(function(){
  var fontStates=[{cls:'',label:'中'},{cls:'fs-large',label:'大'},{cls:'fs-small',label:'小'}];
  var fontIdx=0;
  var fontBtn=document.getElementById('sa-font');
  var themeBtn=document.getElementById('sa-theme');
  function readerIsDark(){
    if(document.body.classList.contains('reader-night'))return true;
    if(document.body.classList.contains('reader-paper'))return false;
    return window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  function syncTheme(){ if(themeBtn)themeBtn.textContent=readerIsDark()?'纸色':'夜读'; }
  if(fontBtn)fontBtn.addEventListener('click',function(){
    fontIdx=(fontIdx+1)%fontStates.length;
    document.body.classList.remove('fs-small','fs-large');
    if(fontStates[fontIdx].cls)document.body.classList.add(fontStates[fontIdx].cls);
    fontBtn.textContent='字号 · '+fontStates[fontIdx].label;
  });
  if(themeBtn)themeBtn.addEventListener('click',function(){
    var dark=readerIsDark();
    document.body.classList.remove('reader-night','reader-paper');
    document.body.classList.add(dark?'reader-paper':'reader-night');
    syncTheme();
  });
  syncTheme();
  var top=document.getElementById('sa-top');
  if(top){
    window.addEventListener('scroll',function(){ top.hidden=window.scrollY<=600; },{passive:true});
    top.addEventListener('click',function(){
      var reduce=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({top:0,behavior:reduce?'auto':'smooth'});
    });
  }
  var swatch=document.getElementById('olo-swatch');
  if(swatch&&window.matchMedia&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
    swatch.addEventListener('pointermove',function(e){
      var r=swatch.getBoundingClientRect();
      swatch.style.setProperty('--mx',((e.clientX-r.left)/r.width*100)+'%');
      swatch.style.setProperty('--my',((e.clientY-r.top)/r.height*100)+'%');
    });
  }
  var lineData={
    '1952':{r:30,label:'4 海里 · 1952',html:'<b>1952年 · 4海里</b>　冰岛把领海从3海里扩到4海里。英国禁止冰岛渔船在英国港口卸货，苏联接手买鱼，1956年英国让步。这是序幕。'},
    '1958':{r:44,label:'12 海里 · 1958',html:'<b>1958年 · 12海里</b>　外国渔船一律禁入。英国派皇家海军护航，“索尔”号与“拉塞尔”号在海上对峙。1961年初，英国承认12海里。'},
    '1972':{r:86,label:'50 海里 · 1972',html:'<b>1972年 · 50海里</b>　冰岛祭出拖网钢缆剪切器，剪断英国拖网船的钢缆。海面上全是撞船；1973年一名冰岛工程师触电身亡，是三场对峙唯一确认的死者。1973年底，英国再次让步。'},
    '1975':{r:150,label:'200 海里 · 1975',html:'<b>1975年 · 200海里</b>　半年撞船35次，冰岛与英国断交。1976年6月，英国接受200海里渔区。1982年，200海里专属经济区写进《联合国海洋法公约》。'}
  };
  var ringFill=document.getElementById('ringNow'),
      ringStroke=document.getElementById('ringNowStroke'),
      ringLabel=document.getElementById('ringLabel'),
      readout=document.getElementById('readout');
  var lineBtns=document.querySelectorAll('#lines .btns button');
  function setYear(y){
    var d=lineData[y]; if(!d||!ringFill)return;
    ringFill.setAttribute('r',d.r); ringStroke.setAttribute('r',d.r);
    ringLabel.textContent=d.label;
    ringLabel.setAttribute('y',String(180-d.r-12));
    readout.innerHTML=d.html;
    lineBtns.forEach(function(b){b.setAttribute('aria-pressed',b.getAttribute('data-y')===y?'true':'false');});
  }
  lineBtns.forEach(function(b){b.addEventListener('click',function(){setYear(b.getAttribute('data-y'));});});
  setYear('1952');
})();
</script>`;

function navLink(a, label, cls) {
  if (!a) {
    return `<a class="${cls}" href="/"><span>全部文章</span><b>返回列表</b></a>`;
  }
  const arrow = cls === 'nav-prev' ? '← ' : '';
  const tail = cls === 'nav-next' ? ' →' : '';
  return `<a class="${cls}" href="/articles/${a.slug}/"><span>${arrow}${label} · <span class="nav-issue">${esc(a.issue)}</span>${tail}</span><b>${esc(a.title)}</b></a>`;
}

let generated = 0;
for (let i = 0; i < articles.length; i++) {
  const a = articles[i];
  const mainRe = new RegExp(`<main id="view-${a.slug}" class="view" hidden>([\\s\\S]*?)</main>`);
  const mm = sourceHtml.match(mainRe);
  if (!mm) { console.warn(`standalone: no article body for ${a.slug}, skipped`); continue; }
  let body = mm[1];
  // Absolute asset paths; drop the in-reader back button (reader bar covers it).
  body = body.replace(/(src|href)="assets\//g, '$1="/assets/');
  body = body.replace(/<button class="back-btn"[^>]*>[\s\S]*?<\/button>/, '');
  // Prev/next as real links (list order is newest first).
  const prev = articles[i + 1]; // older
  const next = articles[i - 1]; // newer
  body = body.replace(/<div class="next-nav">[\s\S]*?<\/div>/,
    `<div class="next-nav">${navLink(prev, '上一篇', 'nav-prev')}${navLink(next, '下一篇', 'nav-next')}</div>`);

  const url = `${SITE}/articles/${a.slug}/`;
  const desc = a.excerpt || a.title;
  const image = a.img ? `${SITE}/${a.img.replace(/^\//, '')}` : '';
  const author = a.byline.replace(/^作者[:：]\s*/, '') || '木芽';
  const jsonLd = {
    '@context': 'https://schema.org', '@type': 'Article',
    headline: a.title, description: desc,
    ...(a.isoDate ? { datePublished: a.isoDate } : {}),
    author: { '@type': 'Person', name: author },
    publisher: { '@type': 'Organization', name: '柏拉那工作室' },
    mainEntityOfPage: url,
    ...(image ? { image } : {}),
    isPartOf: { '@type': 'WebSite', name: '见外', url: `${SITE}/` },
  };
  const page = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="color-scheme" content="light dark" />
<link rel="icon" href="data:," />
<title>《${esc(a.title)}》 · 见外 ${esc(a.issue)}</title>
<meta name="description" content="${esc(desc)}" />
<link rel="canonical" href="${url}" />
<meta property="og:type" content="article" />
<meta property="og:site_name" content="见外" />
<meta property="og:title" content="${esc(a.title)}" />
<meta property="og:description" content="${esc(desc)}" />
<meta property="og:url" content="${url}" />
${image ? `<meta property="og:image" content="${esc(image)}" />` : ''}
${a.isoDate ? `<meta property="article:published_time" content="${a.isoDate}" />` : ''}
<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}" />
<meta name="twitter:title" content="${esc(a.title)}" />
<meta name="twitter:description" content="${esc(desc)}" />
${image ? `<meta name="twitter:image" content="${esc(image)}" />` : ''}
<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
${fontLinks}
${styleBlock}
<link rel="stylesheet" href="/guestbook.css" />
${standaloneCss}
</head>
<body class="standalone" data-article="${esc(a.slug)}">
<header class="standalone-head">
  <a href="/" aria-label="见外首页"><span class="wordmark">见<em>外</em></span></a>
  <span class="sh-meta">${esc(a.issue)} · ${esc(a.date)}${a.cat ? ` · ${esc(a.cat)}` : ''}</span>
</header>
<main id="view-${esc(a.slug)}" class="view view-article standalone">
  <div class="reader-bar">
    <a class="reader-back" href="/">← 返回列表</a>
    <span class="reader-issue">${esc(a.issue)} · ${esc(a.date)}</span>
    <div class="reader-tools">
      <button type="button" id="sa-font" aria-label="切换阅读字号">字号 · 中</button>
      <button type="button" id="sa-theme" aria-label="切换夜读">夜读</button>
      <a class="reader-close" href="/" aria-label="关闭文章">✕</a>
    </div>
  </div>
${body}
  <button type="button" class="reader-top" id="sa-top" aria-label="回顶部" hidden>↑ 回顶部</button>
</main>
<footer class="standalone-foot">
  <span>见外 · 见外，才能见内</span>
  <a id="guestbook-slot" href="/#guestbook">留言</a>
  <span class="colophon">柏拉那工作室出品 · 主编：柏拉那 · 耕牛：木芽 · 商务合作：<a href="mailto:admin@gezhe.ccwu.cc">admin@gezhe.ccwu.cc</a></span>
</footer>
${standaloneScript}
<script defer src="/guestbook.js"></script>
<script defer src="/views.js"></script>
${analytics}
</body>
</html>
`;
  await mkdir(path.join('dist/articles', a.slug), { recursive: true });
  await writeFile(path.join('dist/articles', a.slug, 'index.html'), page);
  generated++;
}

/* ---- sitemap + robots ---- */
const urls = [
  { loc: `${SITE}/`, lastmod: articles[0]?.isoDate },
  ...articles.map((a) => ({ loc: `${SITE}/articles/${a.slug}/`, lastmod: a.isoDate })),
];
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${u.loc}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}</url>`).join('\n')}
</urlset>
`;
await writeFile('dist/sitemap.xml', sitemap);
await writeFile('dist/robots.txt', `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);

console.log(`build complete: dist/index.html (+ Analytics + guestbook) + ${generated} article pages + sitemap/robots + assets`);
