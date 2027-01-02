/* 见外留言板前端 v2 双层（原生 JS 版，照木木 Guestbook.tsx 的功能与 API 契约重写）。
   每篇文章底部“读后留言”只显示/发表该篇留言（articleId=文章 slug）；
   页脚全站墙显示全部留言并标明来自哪篇，旧留言无 articleId 算全站留言。
   接口：GET/POST /api/guestbook（?article=<slug> 只取该篇），
   POST /api/guestbook-admin（同源 Vercel Functions）。
   由 build.mjs 注入独立站 seeall.bbroot.com；Muse 空间版不带此脚本，
   空间页脚的“留言”是链到 https://seeall.bbroot.com/#guestbook 的普通链接。
   每日同步只换 index.html/assets，不要删本文件与 guestbook.css、api/、lib/。
   每日新文章：在下面 QUESTIONS 里按 slug 加一句主编提问即可，
   文后留言区会自动挂到新文章底部（slug 取自 view-<slug>）。 */
(function () {
  'use strict';

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function fmtDate(iso, withTime) {
    var d = new Date(iso);
    if (isNaN(d)) return '';
    return withTime ? d.toLocaleString('zh-CN') : d.toLocaleDateString('zh-CN');
  }

  /* 主编提问：每篇文末一句具体问题，引导读者开口。键为文章 slug。 */
  var QUESTIONS = {
    'born-one-day-apart': '如果国家能用出生日期决定你一辈子不能买什么，你最怕它下一次画在哪样东西上？为什么？',
    'revalue-human-worth': '过去一年里，你有没有哪一刻突然意识到，自己也在用「有没有用」这把尺子量自己？',
    'jules-farewell': '你有没有一个已经消失的 AI、账号或工具？你们最后一次“说话”是什么时候，当时你知道那是最后一次吗？',
    'mirror-life-not-created': '有没有一件东西，你明明快要做出来了，却在最后决定不做——一个功能、一句话、一个计划？让你停下的，是算清了代价，还是心里先有个声音说不行？',
    'beatrice-shilling-restrictor': '你手头有没有一个先顶着用的补丁——临时改法、凑合的工具、绕过去的流程？它顶了多久，后来被什么换掉，还是到今天还在用？',
    'sandy-island-phantom': '你有没有信过一个后来发现不存在的东西——地图上的地点、被反复转发的说法、通讯录里的人？最先让你起疑的是什么？',
    'messiaen-end-of-time': '如果你的日子有一段时间完全由别人安排——住院、陪护、封闭培训，或者别的——你靠什么把那段时间过成自己的？',
    'iceland-book-flood': '如果今晚你要送一个人一本书，并且希望他今晚就开始读，你会送哪一本，送给谁？为什么是这一本？',
    'clint-eastwood-special': '你第一次看伊斯特伍德的电影是哪一部？那时你多大？现在再看，最先注意到的是什么？',
    'tactile-paving-language': '你家附近的盲道，能从头走到尾吗？中途被什么挡住过——共享单车、摊位、台阶，还是它自己突然就断了？',
    'prokudin-gorsky-three-plates': '你手机里有没有一张被 AI 上过色、修过的老照片？你还分得清哪部分是原来就有的、哪部分是后来猜的吗？如果分不清，你还会把它当成“那时候的样子”发给家人看吗？',
    'katsuko-saruhashi-seawater': '你手里有没有一个结果，别人不信的时候，先质疑的是你的方法？如果让你把同一份材料递过去、请对方当面复测一遍，你敢吗，怕的又是什么？',
    'daphne-oram-drawn-sound': '你手边有没有一件工具，你一直觉得它把你想做的事框住了——琴键、软件、表格，或者别的？如果能自己改，你第一处会改哪里？',
    'kiruna-moving-city': '如果有一天，你住的整条街要搬到三公里外，房子可以赔、可以换，你最舍不得带不走的是什么？',
    'te-awa-tupua': '你身边有没有一条河、一棵树或一处老屋，你觉得一直没人替它说话？如果真要选一个人替它开口，你会选谁，凭什么？又怎样防止他把自己的话，塞进它的嘴里？',
    'caedmon-nine-lines': '你写了一半的草稿或刚冒出来的念头，正准备递给另一个人或一套工具帮你整理成篇——就在把文件发出去之前的那一刻，你会犹豫什么？如果对方把你的半成品改得顺畅完整，却不再像你原本想说的那句话，你还会认它吗？',
    'what-is-center': '现在机器已经比你会思考，你还剩下什么？',
    'huining-earthquake': '你老家如果还有一间老屋，你知道它能扛几级地震吗？现在谁住在里面？',
    'wall-history-future': '你身边哪堵墙——小区门禁、信息流、还是心里那堵——最先该开一扇门，钥匙该在谁手里？',
    'data-centre-water': '你家那边，算力先喝水还是人先喝水？',
    'olo': '如果有一种颜色只有你见过，你会怎么向别人形容它？',
    'dark-oxygen': '深海采矿的船开到之前，我们该先弄清石头会不会造氧气吗？',
    'xue-yu-zhan-zheng': '一个小国靠剪钢缆赢了大国，你觉得它赢的是胆量还是道理？',
    'terracotta': '挖出兵马俑的人，名字该不该刻在博物馆的牌子上？',
    'cheval': '你有没有一件明知没用、却坚持了很多年的事？',
    'vesuvius': '一卷烧成炭的书被读出来了，你最想让哪本失传的书回来？',
    'paper': '如果只能带走一本书逃命，你带哪本？',
    'silence': '你上一次听见完全没有人造声音的安静，是在哪里？'
  };

  /* ---------- 页脚入口：替换占位 ---------- */
  var slot = document.getElementById('guestbook-slot');
  var entry = el('button', 'gb-entry', '留言');
  entry.type = 'button';
  entry.id = 'guestbook-entry';
  if (slot && slot.parentNode) slot.parentNode.replaceChild(entry, slot);

  /* ---------- 浮层骨架 ---------- */
  var overlay = el('div', 'gb-overlay');
  overlay.hidden = true;
  var sheet = el('div', 'gb-sheet');
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  overlay.appendChild(sheet);
  document.body.appendChild(overlay);

  var lastFocus = null;
  function openSheet() {
    lastFocus = document.activeElement;
    overlay.hidden = false;
    document.body.style.overflow = 'hidden';
    var c = sheet.querySelector('.gb-close');
    if (c) c.focus();
  }
  function closeSheet() {
    overlay.hidden = true;
    document.body.style.overflow = '';
    if (location.hash === '#guestbook' || location.hash === '#guestbook-admin') {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    }
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  overlay.addEventListener('click', function (e) { if (e.target === overlay) closeSheet(); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !overlay.hidden) closeSheet();
  });

  function sheetHead(title) {
    sheet.innerHTML = '';
    var head = el('div', 'gb-head');
    var mark = el('span', 'wordmark');
    mark.innerHTML = '见<em>外</em>';
    var close = el('button', 'gb-close', '✕');
    close.type = 'button';
    close.setAttribute('aria-label', '关闭');
    close.addEventListener('click', closeSheet);
    head.appendChild(mark);
    head.appendChild(close);
    sheet.appendChild(head);
    sheet.appendChild(el('h2', null, title));
  }

  /* ---------- 留言墙 + 表单（全站墙与文后留言共用） ---------- */
  function mountPanel(container, opts) {
    opts = opts || {};
    var articleId = opts.articleId || '';
    var articleTitle = opts.articleTitle || '';
    var token = '';
    var formWrap = el('div');
    var listWrap = el('div', 'gb-list');
    listWrap.appendChild(el('p', 'gb-empty', '正在加载留言…'));
    container.appendChild(formWrap);
    container.appendChild(listWrap);

    function renderForm(state) {
      formWrap.innerHTML = '';
      if (!state.configured) {
        formWrap.appendChild(el('p', 'gb-closed', '留言板正在开通中，稍后再来。'));
        return;
      }
      if (!state.enabled) {
        formWrap.appendChild(el('p', 'gb-closed', '留言板暂时只读展示，站长休息中。'));
        return;
      }
      var form = el('form', 'gb-form');
      form.setAttribute('novalidate', '');
      var row = el('div', 'gb-row');
      var name = el('input'); name.type = 'text'; name.maxLength = 30;
      name.placeholder = '你的昵称（必填）'; name.autocomplete = 'nickname';
      var email = el('input'); email.type = 'email'; email.maxLength = 80;
      email.placeholder = '邮箱（可选，不公开）'; email.autocomplete = 'email';
      row.appendChild(name); row.appendChild(email);
      var content = el('textarea'); content.maxLength = 500; content.rows = 4;
      content.placeholder = '写点什么……（500 字以内）';
      var honey = el('input', 'gb-honeypot'); honey.type = 'text'; honey.name = 'website';
      honey.tabIndex = -1; honey.autocomplete = 'off'; honey.setAttribute('aria-hidden', 'true');
      var actions = el('div', 'gb-actions');
      var submit = el('button', 'gb-submit', '留言'); submit.type = 'submit';
      var count = el('span', 'gb-count', '0 / 500');
      var notice = el('p', 'gb-notice');
      actions.appendChild(submit); actions.appendChild(count); actions.appendChild(notice);
      content.addEventListener('input', function () {
        count.textContent = content.value.length + ' / 500';
      });
      form.appendChild(row);
      form.appendChild(content);
      form.appendChild(honey);
      form.appendChild(actions);
      form.appendChild(el('p', 'gb-note',
        '无需注册。干净的留言会直接显示；带链接、联系方式或广告词的会被自动扣下待站长查看。邮箱不公开，IP 仅以加密形式保存用于防刷。'));
      formWrap.appendChild(form);

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (!name.value.trim() || !content.value.trim()) {
          notice.textContent = '昵称和留言都要填哦。';
          return;
        }
        submit.disabled = true;
        submit.textContent = '正在发送…';
        notice.textContent = '';
        fetch('/api/guestbook', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: name.value, email: email.value, content: content.value,
            website: honey.value, token: token,
            articleId: articleId, articleTitle: articleTitle
          })
        }).then(function (r) { return r.json(); }).then(function (d) {
          if (!d.ok) {
            notice.textContent = d.error || '发送失败，稍后再试。';
          } else if (d.status === 'published') {
            notice.textContent = '留言上墙啦，谢谢你来。';
            content.value = ''; count.textContent = '0 / 500';
            load();
          } else {
            /* 被扣或被拒，前台一律只说这一句，不教人摸规则 */
            notice.textContent = '留言已收到，稍后显示。';
            content.value = ''; count.textContent = '0 / 500';
          }
        }).catch(function () {
          notice.textContent = '网络好像不太顺，稍后再试。';
        }).then(function () {
          submit.disabled = false;
          submit.textContent = '留言';
        });
      });
    }

    function renderList(messages) {
      listWrap.innerHTML = '';
      if (!messages.length) {
        listWrap.appendChild(el('p', 'gb-empty', '还没有留言。第一句，留给你。'));
        return;
      }
      messages.forEach(function (m) {
        var item = el('div', 'gb-msg');
        var head = el('p', 'gb-msg-head');
        head.appendChild(el('span', 'gb-msg-name', m.name));
        if (m.role) head.appendChild(el('span', 'gb-msg-role', m.role));
        if (!articleId && m.articleTitle) {
          head.appendChild(el('span', 'gb-msg-from', '来自《' + m.articleTitle + '》'));
        }
        head.appendChild(el('span', 'gb-msg-date', fmtDate(m.createdAt)));
        item.appendChild(head);
        item.appendChild(el('p', 'gb-msg-body', m.content));
        listWrap.appendChild(item);
      });
    }

    function load() {
      var url = '/api/guestbook' + (articleId ? '?article=' + encodeURIComponent(articleId) : '');
      fetch(url).then(function (r) { return r.json(); }).then(function (d) {
        token = d.token || '';
        renderForm({ configured: d.configured !== false, enabled: d.enabled !== false });
        renderList(d.messages || []);
      }).catch(function () {
        renderForm({ configured: false, enabled: true });
        listWrap.innerHTML = '';
        listWrap.appendChild(el('p', 'gb-empty', '留言板加载失败，刷新试试。'));
      });
    }
    load();
  }

  function renderGuestbook() {
    sheetHead('留言');
    sheet.appendChild(el('p', 'gb-lede', '读到这里，留句话吧。见外的人，在这里见一面。'));
    mountPanel(sheet, {});
  }

  /* ---------- 文后留言：挂到每篇文章底部（来源之后、上下篇之前） ---------- */
  var mountedArticles = {};
  function mountArticle(slug) {
    if (!slug || mountedArticles[slug]) return;
    var view = document.getElementById('view-' + slug);
    if (!view) return;
    mountedArticles[slug] = true;
    var h1 = view.querySelector('.article-head h1');
    var title = h1 ? h1.textContent.trim() : slug;
    var section = el('section', 'gb-article');
    section.appendChild(el('h2', 'gb-article-title', '读后留言'));
    var q = QUESTIONS[slug];
    if (q) section.appendChild(el('p', 'gb-question', '主编提问：' + q));
    var nav = view.querySelector('.next-nav');
    if (nav && nav.parentNode) nav.parentNode.insertBefore(section, nav);
    else view.appendChild(section);
    mountPanel(section, { articleId: slug, articleTitle: title });
  }
  document.addEventListener('click', function (e) {
    var open = e.target.closest ? e.target.closest('[data-open]') : null;
    if (open) mountArticle(open.getAttribute('data-open'));
  });
  var initialSlug = (location.hash || '').replace('#', '');
  if (initialSlug && initialSlug !== 'guestbook' && initialSlug !== 'guestbook-admin') {
    mountArticle(initialSlug);
  }
  // Standalone article pages (/articles/<slug>/, build-generated) carry
  // the slug on <body data-article>; mount that article's panel directly.
  var pageSlug = document.body && document.body.getAttribute('data-article');
  if (pageSlug) mountArticle(pageSlug);

  /* ---------- 后台（#guestbook-admin） ---------- */
  function renderAdmin() {
    sheetHead('留言板后台');
    sheet.appendChild(el('p', 'gb-lede',
      '站长专用。待审留言点“通过上墙”即可，广告点“删除”，刷屏的点“删除并封禁”。'));

    var bar = el('div', 'gb-admin-bar');
    var password = el('input'); password.type = 'password';
    password.placeholder = '后台密码'; password.autocomplete = 'current-password';
    var viewBtn = el('button', 'gb-submit', '查看留言'); viewBtn.type = 'button';
    var exportBtn = el('button', 'gb-btn', '导出 JSON'); exportBtn.type = 'button';
    bar.appendChild(password); bar.appendChild(viewBtn); bar.appendChild(exportBtn);
    sheet.appendChild(bar);
    var notice = el('p', 'gb-notice');
    sheet.appendChild(notice);
    var listWrap = el('div');
    sheet.appendChild(listWrap);

    function call(action, id) {
      return fetch('/api/guestbook-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: password.value, action: action, id: id })
      }).then(function (r) { return r.json(); }).then(function (d) {
        if (!d.ok) { notice.textContent = d.error || '操作失败'; return null; }
        notice.textContent = '';
        return d;
      }).catch(function () {
        notice.textContent = '网络好像不太顺，稍后再试。';
        return null;
      });
    }

    var labels = { held: '待审', published: '已上墙', rejected: '已自动拒绝', deleted: '已删除' };
    function renderItems(items) {
      listWrap.innerHTML = '';
      if (!items.length) {
        listWrap.appendChild(el('p', 'gb-empty', '还没有留言。'));
        return;
      }
      items.forEach(function (m) {
        var item = el('div', 'gb-item');
        var head = el('p', 'gb-msg-head');
        head.appendChild(el('span', 'gb-msg-name', m.name));
        head.appendChild(el('span',
          'gb-status' + (m.status === 'held' ? ' gb-status-held' : ''),
          labels[m.status] || m.status));
        head.appendChild(el('span', 'gb-msg-date', fmtDate(m.createdAt, true)));
        if (m.articleTitle) head.appendChild(el('span', 'gb-msg-from', '来自《' + m.articleTitle + '》'));
        item.appendChild(head);
        item.appendChild(el('p', 'gb-msg-body', m.content));
        if (m.hits && m.hits.length) {
          item.appendChild(el('p', 'gb-item-meta', '被拦原因：' + m.hits.join('、') +
            (m.score != null ? '（评分 ' + m.score + '）' : '')));
        }
        if (m.email) item.appendChild(el('p', 'gb-item-meta', '邮箱：' + m.email));
        var actions = el('div', 'gb-item-actions');
        function addBtn(text, action, danger) {
          var b = el('button', 'gb-btn' + (danger ? ' gb-btn-danger' : ''), text);
          b.type = 'button';
          b.addEventListener('click', function () {
            call(action, m.id).then(function (d) { if (d) load(); });
          });
          actions.appendChild(b);
        }
        if (m.status !== 'published') addBtn('通过上墙', 'approve');
        if (m.status !== 'deleted') addBtn('删除', 'delete');
        addBtn('删除并封禁', 'ban', true);
        item.appendChild(actions);
        listWrap.appendChild(item);
      });
    }
    function load() {
      call('list').then(function (d) { if (d) renderItems(d.items || []); });
    }
    viewBtn.addEventListener('click', load);
    password.addEventListener('keydown', function (e) { if (e.key === 'Enter') load(); });
    exportBtn.addEventListener('click', function () {
      call('export').then(function (d) {
        if (!d) return;
        var blob = new Blob([JSON.stringify(d.items || [], null, 2)], { type: 'application/json' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'guestbook-export.json';
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
      });
    });
  }

  /* ---------- 入口与哈希路由 ---------- */
  entry.addEventListener('click', function () {
    renderGuestbook();
    openSheet();
    try { history.replaceState(null, '', '#guestbook'); } catch (e) {}
  });
  function route() {
    if (location.hash === '#guestbook') { renderGuestbook(); openSheet(); }
    else if (location.hash === '#guestbook-admin') { renderAdmin(); openSheet(); }
  }
  window.addEventListener('hashchange', route);
  route();
})();
