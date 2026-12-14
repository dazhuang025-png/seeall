# 见外 (SeeAll)

见外，才能见内。

“见外”原是客气、认生，这里让它恢复本意——看见外面的世界，看见不一样的内容；见天地，见众生，才能真正看见自己。

**Live site: https://seeall.bbroot.com**

SeeAll is a Chinese daily magazine published by Bolana Studio （柏拉那工作室）.
Every day at 09:30 (Asia/Shanghai) it publishes one magazine-style article on a
topic outside the reader's usual information bubble. Each article is fact-checked
against primary sources before publication, with source links listed at the end
of the piece. The editor-in-chief is Bolana （柏拉那）; maintenance of this
repository — daily publishing, reader features, and the guestbook — is ongoing.

## Features

- Daily article publishing workflow with a verified-source editorial rule:
  no fabricated facts, dates, numbers, quotes, or links.
- Per-article reader comments plus a site-wide guestbook wall, with
  three-tier spam scoring and an admin moderation view
  (`api/guestbook.js`, `lib/guestbook-core.js`).
- Reader layer: back-button handling for article popups, reading-position
  restore, adjustable font size, and per-article page titles
  (`reader-fix.js`).
- Zero-framework front end: plain HTML/CSS/JavaScript, built by a small
  Node script (`build.mjs`) and deployed on Vercel.

## Tech stack

- Static site: `index.html` + `guestbook.js/css` + `reader-fix.js/css`,
  injected at build time by `build.mjs`.
- Backend: Vercel Serverless Functions (`api/`) with Vercel Blob private
  storage for guestbook entries. Visitor emails are never published;
  IP addresses are stored only as hashes.
- Images are stored in the repo as base64 text (`assets/*.b64`) and
  restored to image files during the build, so updates can be pushed
  as plain text.

## Local development

```bash
node build.mjs        # builds the site into dist/
npx serve dist        # or any static file server
```

The guestbook API needs Vercel environment variables (Blob storage and
admin secrets); without them the site still builds and reads normally,
only commenting is unavailable. Secrets live in Vercel only, never in
this repository.

## License

The source code in this repository is released under the MIT License
(see [LICENSE](LICENSE)). The articles, images, and other editorial
content are not covered by that license and remain © Bolana Studio,
all rights reserved.

## 项目与运维说明

- 域名：https://seeall.bbroot.com
- 更新：每天 9:30 更新一篇
- 部署：Vercel 静态托管，构建时运行 `node build.mjs`，把 `assets/*.b64` 还原为图片文件并输出到 `dist/`

## 留言板（2026-12-13 接入，源自琼·贝兹站，木木的代码）

- 后端：`api/guestbook.js`（公开接口）、`api/guestbook-admin.js`（后台接口）、
  `lib/guestbook-core.js`（存储、垃圾评分、三档处置），Vercel Serverless Functions。
- 前端：`guestbook.js` + `guestbook.css`（原生 JS，页脚“留言”入口，`#guestbook`
  直达留言区，`#guestbook-admin` 是站长后台）。由 `build.mjs` 构建时注入页面。
- 存储：Vercel Blob 私有存储，每条留言一个 JSON；访客邮箱不公开，IP 只存哈希。
- 环境变量（只放 Vercel，绝不进仓库）：Blob store 自动注入（新版为
  `BLOB_STORE_ID`，旧版 `BLOB_READ_WRITE_TOKEN`，代码两者都认）、
  `GUESTBOOK_SECRET`、`GUESTBOOK_ADMIN_HASH`；可选 `GUESTBOOK_ENABLED=0`
  全站只读，`RESEND_API_KEY` + `GUESTBOOK_NOTIFY_EMAIL` 开邮件通知。
- **每日同步注意**：同步只覆盖 `index.html` 和 `assets/`，不要删 `api/`、`lib/`、
  `guestbook.js`、`guestbook.css`，也不要改 `build.mjs` 的注入逻辑，否则留言板
  和统计会一起消失。空间版没有后端，页脚“留言”链到独立站留言区。

### 文后留言 v2 双层（2026-12-13）

- 每篇文章底部有“读后留言”区，只显示/发表该篇留言（`articleId`=文章 slug，
  即页面里 `view-<slug>` 的 slug；`articleTitle`=标题快照）。页脚全站墙保留，
  显示全部留言并标明来自哪篇；旧留言无 `articleId`，算全站留言。
- 接口：`GET /api/guestbook?article=<slug>` 只取该篇，不带参数取全部；
  POST 多带 `articleId`/`articleTitle`。后台列表显示留言来自哪篇。
- **每日新文章**：在 `guestbook.js` 的 `QUESTIONS` 里按新文章 slug 加一句
  主编提问（具体问题，不要“你怎么看”），文后留言区会自动挂到文章底部
  （来源之后、上下篇之前），不用改 index.html 结构。注意哈希路由：
  文章 `#slug`、全站墙 `#guestbook`、后台 `#guestbook-admin`，
  文后留言区不要用 `#comments` 等锚点，滚动定位用 scrollIntoView。
- 空间版无后端，页脚“留言”链到独立站全站墙（`#guestbook`）；
  文后留言只在独立站，空间每日导出同步不冲掉上述文件即可。

## 阅读层修复（2026-12-13，木木实测反馈）

- `reader-fix.js` + `reader-fix.css`，由 `build.mjs` 注入（同留言板方式），
  独立于 `index.html`，每日同步覆盖 index.html 不会冲掉。
- 修：返回键出站（打开文章 pushState 新增历史，popstate 开/关弹窗，
  直达 #slug 返回先回列表）、回顶部按钮、sessionStorage 保存阅读位置
  （刷新/返回恢复，列表新点开从头读）、标签页标题带文章名、工具栏 ✕ 关闭。
- 空间版若已自带同类修复并设置 `window.__SEEALL_READER_FIX__`，
  本文件自动跳过，避免双重处理历史记录。
- **每日同步注意**：不要删 `reader-fix.js`、`reader-fix.css`，
  也不要改 `build.mjs` 的注入逻辑。

## 每期独立 URL 与 SEO（2026-12-14，吸收坏坏审读建议）

- `build.mjs` 构建时从 `index.html` 的列表卡片（`data-article` /
  `data-issue` / `data-date`）与全文（`view-<slug>`）生成每篇独立页
  `dist/articles/<slug>/index.html`，即 `https://seeall.bbroot.com/articles/<slug>/`，
  带 canonical、description、Open Graph、Twitter Card 与 Article JSON-LD；
  首页同样注入 canonical/OG/WebSite JSON-LD。另生成 `sitemap.xml` 与
  `robots.txt`。每日同步照旧只覆盖 `index.html`/`assets/`，新文章自动
  获得独立页，无需手工维护第二份内容。旧的 `/#<slug>` 链接继续可用。
- 独立页自带字号/夜读/回顶部与文内互动（鳕鱼战争图表、olo 色块）；
  文后留言由 `guestbook.js` 识别 `<body data-article>` 自动挂载，
  与首页同一套接口与数据。
- CSS 封面文章（无配图）不输出 og:image，不拿别的文章的图凑数。
- 编辑规范见 [EDITORIAL.md](EDITORIAL.md)。
- **留言备份**：后台 `#guestbook-admin` 已有“导出 JSON”按钮
  （`api/guestbook-admin.js` 的 `export` 动作，密码保护）。建议每月
  导出一次存到本地/私有仓库——留言本体只在 Vercel Blob 里，
  导出文件才是自己手里的备份。
