# 见外

见外，才能见内。

“见外”原是客气、认生，这里让它恢复本意——看见外面的世界，看见不一样的内容；见天地，见众生，才能真正看见自己。

- 域名：https://seeall.bbroot.com
- 更新：每天 9:30 更新一篇
- 部署：Vercel 静态托管，构建时运行 `node build.mjs`，把 `assets/*.b64` 还原为图片文件并输出到 `dist/`

图片以 base64 文本（`.b64`）存放在仓库中，构建脚本负责还原，方便通过文本方式推送更新。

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
