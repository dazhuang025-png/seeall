/* 见见：主页右下角陪读者（2026-12-15，木芽素材、木木接入）。
   由 build.mjs 注入，与 jianjian.css 成对。状态机只有三态：
   idle 待机扫视（循环）→ 鼠标划过 observe 举放大镜（播完回 idle）
   → 点击 react 震惊无语坏笑（播完回 idle）。移动端点按即 react。
   不碰 api/、lib/ 与 guestbook 注入逻辑。 */
(function () {
  if (window.__SEEALL_JIANJIAN__) return;
  window.__SEEALL_JIANJIAN__ = true;

  var SRC = {
    idle: 'jianjian/jianjian-idle.webm',
    observe: 'jianjian/jianjian-observe.webm',
    react: 'jianjian/jianjian-react.webm',
    poster: 'jianjian/jianjian-character.webp'
  };
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  var btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'jianjian';
  btn.setAttribute('aria-label', '见见，点一下逗逗它');
  btn.title = '见见';

  var video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  video.setAttribute('aria-hidden', 'true');
  video.poster = SRC.poster;
  video.preload = 'auto';

  // 浏览器不支持 WebM/VP9 时退回定妆图，至少见见还在
  if (!video.canPlayType('video/webm; codecs="vp9"')) {
    var img = document.createElement('img');
    img.src = SRC.poster;
    img.alt = '';
    btn.appendChild(img);
    document.body.appendChild(btn);
    return;
  }
  btn.appendChild(video);
  document.body.appendChild(btn);

  var state = 'idle'; // idle | observe | react

  function play(next) {
    state = next;
    video.loop = next === 'idle' && !reduceMotion;
    if (video.getAttribute('src') !== SRC[next]) video.src = SRC[next];
    video.currentTime = 0;
    var p = video.play();
    if (p && p.catch) p.catch(function () { /* 自动播放被拦就停在 poster */ });
  }

  video.addEventListener('ended', function () {
    if (state !== 'idle') play('idle');
  });
  video.addEventListener('error', function () {
    if (state !== 'idle') play('idle');
  }, true);

  if (finePointer && !reduceMotion) {
    btn.addEventListener('mouseenter', function () {
      if (state === 'idle') play('observe');
    });
    btn.addEventListener('mouseleave', function () {
      if (state === 'observe') play('idle');
    });
  }

  btn.addEventListener('click', function () {
    if (state !== 'react') play('react');
  });

  // 页面不可见时暂停，回来再续，省电也省流量
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) video.pause();
    else if (!reduceMotion || state !== 'idle') video.play().catch(function () {});
  });

  if (reduceMotion) {
    // 尊重减少动态：静止在定妆图，点按才演 react
    video.src = SRC.idle;
    video.load();
  } else {
    play('idle');
  }
})();
