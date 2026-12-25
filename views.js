/* 见外阅读量: per-article view counts, displayed on the cards and in
   the reader. Injected by build.mjs like guestbook.js — daily sync
   overwrites only index.html/assets, never delete this file or
   api/views.js, or the counts disappear.
   One count per article per browser session (sessionStorage), so
   refreshing or reopening in the same session does not inflate it. */
(function () {
  'use strict';
  if (navigator.webdriver) return;

  var style = document.createElement('style');
  style.textContent =
    '.view-count{white-space:nowrap}' +
    '.view-count::before{content:"·";margin-right:.55em;opacity:.55}';
  document.head.appendChild(style);

  var counts = {};
  var slots = {}; // slug -> [elements]

  function fmt(n) { return '阅读 ' + n; }
  function render(slug) {
    (slots[slug] || []).forEach(function (el) { el.textContent = fmt(counts[slug] || 0); });
  }
  function addSlot(slug, parent) {
    if (!slug || !parent) return;
    var el = document.createElement('span');
    el.className = 'view-count';
    el.textContent = fmt(counts[slug] || 0);
    parent.appendChild(el);
    (slots[slug] = slots[slug] || []).push(el);
  }

  // Homepage cards (cover + entries) and in-reader header.
  document.querySelectorAll('[data-article]').forEach(function (card) {
    var slug = card.getAttribute('data-article');
    if (card.tagName === 'BODY') return; // standalone handled below
    addSlot(slug, card.querySelector('.meta'));
  });
  document.querySelectorAll('main.view-article[id^="view-"]').forEach(function (view) {
    var slug = view.id.slice('view-'.length);
    addSlot(slug, view.querySelector('.reader-issue'));
  });
  // Standalone article page: <body data-article="slug">.
  var standalone = document.body.getAttribute('data-article');
  if (standalone) addSlot(standalone, document.querySelector('.sh-meta'));

  fetch('/api/views', { headers: { accept: 'application/json' } })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (data) {
      if (!data || !data.counts) return;
      counts = data.counts;
      Object.keys(slots).forEach(render);
    })
    .catch(function () { /* counts stay at the placeholder */ });

  function countView(slug) {
    if (!slug) return;
    var key = 'seeall-viewed:' + slug;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
    } catch (e) { /* private mode: count anyway */ }
    fetch('/api/views', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ slug: slug }),
      keepalive: true,
    })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (data && typeof data.count === 'number') {
          counts[slug] = data.count;
          render(slug);
        }
      })
      .catch(function () {});
  }

  if (standalone) countView(standalone);

  // Homepage reader: opening an article counts; so does landing on #slug.
  document.addEventListener('click', function (e) {
    var btn = e.target.closest && e.target.closest('[data-open]');
    if (btn) countView(btn.getAttribute('data-open'));
  });
  function fromHash() {
    var slug = (location.hash || '').replace(/^#/, '');
    if (slug && document.getElementById('view-' + slug)) countView(slug);
  }
  window.addEventListener('hashchange', fromHash);
  fromHash();
})();
