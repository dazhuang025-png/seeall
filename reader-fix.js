/* 见外阅读层修复（2026-12-13，木木实测反馈）
 * 由 build.mjs 构建时注入，独立于 index.html，每日空间导出同步不会冲掉。
 * 若空间版已自带同类修复（window.__SEEALL_READER_FIX__），本文件自动跳过，
 * 避免双重处理历史记录。
 *
 * 修什么：
 * 1. 返回键出站：index.html 的 show() 用 replaceState 改 #slug，历史里只有
 *    一条记录，按返回直接离站。这里在打开文章前 pushState 新增一条，
 *    show() 的 replaceState 正好落在新记录上；popstate 时按 hash 开/关文章。
 * 2. 回顶部按钮：滚动超过一屏多后出现。
 * 3. 阅读位置：sessionStorage 按 slug 保存，刷新/返回恢复；
 *    从列表新点开从头读（不恢复旧位置）。
 * 4. 标签页标题带文章名；阅读工具栏加 ✕ 关闭按钮。
 */
(function () {
  'use strict';
  if (window.__SEEALL_READER_FIX__) return;
  window.__SEEALL_READER_FIX__ = true;

  var SITE_TITLE = document.title;
  var views = {};   // slug -> 阅读层元素
  var titles = {};  // slug -> 文章标题
  document.querySelectorAll('[data-article]').forEach(function (el) {
    var slug = el.getAttribute('data-article');
    var view = document.getElementById('view-' + slug);
    if (!view) return;
    views[slug] = view;
    var btn = el.querySelector('.title-btn');
    titles[slug] = btn ? btn.textContent.trim() : '';
  });
  var slugs = Object.keys(views);
  if (!slugs.length) return;

  function openSlug() {
    for (var i = 0; i < slugs.length; i++) {
      if (!views[slugs[i]].hidden) return slugs[i];
    }
    return null;
  }
  function hashSlug() {
    var h = (location.hash || '').replace('#', '');
    return views[h] ? h : null;
  }

  /* ---------- 阅读位置保存 ---------- */
  var saveTimer = null;
  function saveScroll(slug) {
    try {
      sessionStorage.setItem('seeall-scroll-' + slug, String(views[slug].scrollTop));
    } catch (e) {}
  }
  function restoreScroll(slug) {
    var y = 0;
    try { y = parseInt(sessionStorage.getItem('seeall-scroll-' + slug) || '0', 10) || 0; } catch (e) {}
    if (y > 0) {
      requestAnimationFrame(function () { views[slug].scrollTop = y; });
    }
  }

  /* ---------- ✕ 关闭 + 回顶部 ---------- */
  slugs.forEach(function (slug) {
    var view = views[slug];
    var bar = view.querySelector('.reader-bar');
    if (bar && !bar.querySelector('.reader-close')) {
      var close = document.createElement('button');
      close.type = 'button';
      close.className = 'reader-close';
      close.setAttribute('data-back', '');
      close.setAttribute('aria-label', '关闭文章');
      close.textContent = '✕';
      bar.appendChild(close);
    }
    var top = document.createElement('button');
    top.type = 'button';
    top.className = 'reader-top';
    top.setAttribute('aria-label', '回顶部');
    top.textContent = '↑ 回顶部';
    top.hidden = true;
    top.addEventListener('click', function () {
      view.scrollTo({ top: 0, behavior: 'smooth' });
    });
    view.appendChild(top);

    view.addEventListener('scroll', function () {
      top.hidden = view.scrollTop < 700;
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(function () { saveScroll(slug); }, 200);
    }, { passive: true });
  });

  /* ---------- 标签页标题 ---------- */
  function syncTitle() {
    var slug = openSlug();
    document.title = slug && titles[slug]
      ? '《' + titles[slug] + '》 · 见外'
      : SITE_TITLE;
  }
  var observer = new MutationObserver(syncTitle);
  slugs.forEach(function (slug) {
    observer.observe(views[slug], { attributes: true, attributeFilter: ['hidden'] });
  });

  /* ---------- 历史记录：打开文章新增一条 ---------- */
  var pushed = 0;        // 本次会话我们 push 过的文章记录数
  var programmatic = false; // popstate 驱动的开/关，不再 push

  // 捕获阶段先于 index.html 的点击处理运行：先 push 一条，
  // 随后 show() 的 replaceState 把这条记录改成 #slug。
  document.addEventListener('click', function (e) {
    if (programmatic || !e.target.closest) return;
    var open = e.target.closest('[data-open]');
    if (open && views[open.getAttribute('data-open')]) {
      try {
        history.pushState({ seeallArticle: open.getAttribute('data-open') },
          '', '#' + open.getAttribute('data-open'));
        pushed++;
      } catch (err) {}
      return;
    }
    // 主动关闭（返回列表 / ✕ / 点弹窗外空白）：有我们 push 的记录就走
    // history.back()，让 popstate 统一关弹窗，历史栈保持干净。
    var back = e.target.closest('[data-back]');
    var backdrop = e.target.classList && e.target.classList.contains('view-article');
    if ((back || backdrop) && openSlug() && pushed > 0) {
      e.stopPropagation();
      e.preventDefault();
      history.back();
    }
  }, true);

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || programmatic) return;
    var about = document.getElementById('about-overlay');
    if (about && !about.hidden) return; // 关于弹窗优先，交给原逻辑
    if (openSlug() && pushed > 0) {
      e.stopPropagation();
      history.back();
    }
  }, true);

  function dispatchOpen(slug) {
    var el = document.querySelector('[data-open="' + slug + '"]');
    if (!el) return;
    programmatic = true;
    el.click();
    programmatic = false;
    restoreScroll(slug);
  }
  function dispatchClose() {
    var slug = openSlug();
    if (!slug) return;
    var back = views[slug].querySelector('[data-back]');
    if (!back) return;
    programmatic = true;
    back.click(); // show('list') 的 replaceState 落在当前（列表）记录上，无害
    programmatic = false;
  }

  window.addEventListener('popstate', function () {
    var target = hashSlug();
    if (target) {
      if (openSlug() !== target) dispatchOpen(target);
    } else if (!location.hash || location.hash === '#') {
      dispatchClose();
    }
    // #guestbook / #guestbook-admin 交给留言板路由，不动文章层
    syncTitle();
  });

  /* ---------- 直接以 #slug 链接打开 ---------- */
  // index.html 已在加载时打开该篇（replaceState）。在它下面垫一条列表记录：
  // 先把当前记录改回列表地址，再 push 文章记录。这样按返回先回列表，
  // 再按返回才离站，不困住人。
  var initial = hashSlug();
  if (initial && openSlug() === initial) {
    try {
      history.replaceState({ seeallList: true }, '', location.pathname + location.search);
      history.pushState({ seeallArticle: initial }, '', '#' + initial);
      pushed++;
    } catch (err) {}
    restoreScroll(initial); // 刷新后回到读到的位置
  }
  syncTitle();
})();
