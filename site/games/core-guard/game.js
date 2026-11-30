(() => {
  'use strict';
  const V = window.UTR;
  const AR = V.lang === 'ar';
  const TEXT = AR
    ? { score: 'النقاط', lives: 'الأرواح', swap: 'بدّل اللون', hint: 'حرّك الدرع نحو الخطر. اضغط لتبديل لونه.',
        title: 'حارس النواة', intro: 'الدرع يصد الجسيم الذي له نفس لونه فقط: دائرة زرقاء أو معيّن وردي.', start: 'ابدأ',
        paused: 'متوقف مؤقتًا', resume: 'أكمل', over: 'انطفأت النواة', result: (n) => `صددت ${n} من الجسيمات.`, again: 'العب مرة أخرى',
        ad: 'شاهد إعلانًا للحصول على حياة إضافية', back: 'حياة إضافية' }
    : { score: 'Score', lives: 'Lives', swap: 'Switch color', hint: 'Aim the shield at the danger. Tap to switch its color.',
        title: 'Core Guard', intro: 'The shield only stops particles of its own color: blue circles or pink diamonds.', start: 'Start',
        paused: 'Paused', resume: 'Resume', over: 'Core offline', result: (n) => `Particles blocked: ${n}.`, again: 'Play again',
        ad: 'Watch an ad for an extra life', back: 'Extra life' };
  const num = new Intl.NumberFormat(AR ? 'ar-EG' : 'en').format;
  document.documentElement.lang = V.lang;
  document.documentElement.dir = AR ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-text]').forEach((el) => { el.textContent = TEXT[el.dataset.text]; });

  const $ = (id) => document.getElementById(id);
  const canvas = $('stage');
  const ctx = canvas.getContext('2d');
  const COLORS = ['#38e8ff', '#ff4fd8'];
  const CORE = 38;
  const SHIELD = 104;
  const HALF = 0.72;
  const TAU = Math.PI * 2;

  let view = { w: 600, h: 600, scale: 1, reach: 420 };
  let mode = 'ready';
  let game;
  let last = 0;
  const keys = new Set();

  const rand = (a, b) => a + Math.random() * (b - a);
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  function reset() {
    game = { angle: -Math.PI / 2, color: 0, lives: 3, score: 0, time: 0, wait: 0.6, dots: [], bits: [], spawnAngle: -Math.PI / 2, hurt: 0, revived: false };
    hud();
  }

  function hud() {
    $('score').textContent = num(game.score);
    $('lives').textContent = num(game.lives);
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const scale = Math.min(w, h) / 480;
    view = { w, h, dpr, scale, reach: Math.hypot(w, h) / 2 / scale };
    draw();
  }

  function swap() {
    if (mode !== 'running') return;
    game.color = 1 - game.color;
  }

  function spawn() {
    const speed = Math.min(210, 92 + game.time * 1.6);
    const interval = Math.max(0.62, 1.55 - game.time * 0.012);
    // The next particle never appears further round than the shield can travel in time.
    game.spawnAngle += rand(-1, 1) * Math.min(2.6, interval * 2.3);
    const color = Math.random() < 0.5 ? 0 : 1;
    // Start every particle the same distance out, so arrival order matches spawn order on any screen.
    game.dots.push({ a: game.spawnAngle, d: Math.max(330, Math.min(view.reach, 420)), speed, color, checked: false });
    game.wait = interval;
  }

  function burst(x, y, color) {
    for (let i = 0; i < 12; i++) {
      const a = rand(0, TAU);
      const s = rand(40, 180);
      game.bits.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.5, color });
    }
  }

  function update(dt) {
    game.time += dt;
    game.hurt = Math.max(0, game.hurt - dt);
    const steer = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
    game.angle += steer * 4.6 * dt;
    game.wait -= dt;
    if (game.wait <= 0) spawn();

    for (const p of game.dots) {
      p.d -= p.speed * dt;
      if (!p.checked && p.d <= SHIELD + 9) {
        p.checked = true;
        if (p.color === game.color && Math.abs(wrap(p.a - game.angle)) <= HALF + 0.08) {
          p.dead = true;
          game.score++;
          burst(Math.cos(p.a) * SHIELD, Math.sin(p.a) * SHIELD, p.color);
          hud();
        }
      }
      if (!p.dead && p.d <= CORE + 6) {
        p.dead = true;
        game.lives--;
        game.hurt = 0.35;
        burst(Math.cos(p.a) * CORE, Math.sin(p.a) * CORE, p.color);
        hud();
        if (game.lives <= 0) return end();
      }
    }
    game.dots = game.dots.filter((p) => !p.dead);
    for (const b of game.bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt; }
    game.bits = game.bits.filter((b) => b.life > 0);
  }

  function shape(x, y, r, color) {
    ctx.beginPath();
    if (color === 0) ctx.arc(x, y, r, 0, TAU);
    else {
      ctx.moveTo(x, y - r * 1.3);
      ctx.lineTo(x + r * 1.3, y);
      ctx.lineTo(x, y + r * 1.3);
      ctx.lineTo(x - r * 1.3, y);
      ctx.closePath();
    }
  }

  function draw() {
    if (!game) return;
    const { w, h, dpr = 1, scale } = view;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0d0a2b';
    ctx.fillRect(0, 0, w, h);
    ctx.translate(w / 2, h / 2);
    ctx.scale(scale, scale);

    ctx.strokeStyle = '#231c60';
    ctx.lineWidth = 1.5;
    for (const r of [SHIELD, 170, 240, 330]) { ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke(); }

    const color = COLORS[game.color];
    ctx.strokeStyle = color;
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.shadowColor = color;
    ctx.shadowBlur = 24;
    ctx.beginPath();
    ctx.arc(0, 0, SHIELD, game.angle - HALF, game.angle + HALF);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#0d0a2b';
    shape(Math.cos(game.angle) * SHIELD, Math.sin(game.angle) * SHIELD, 4, game.color);
    ctx.fill();

    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 3;
      ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * CORE, Math.sin(a) * CORE);
    }
    ctx.closePath();
    ctx.fillStyle = game.hurt > 0 ? '#ff7a7a' : '#d4ff3a';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 26 + Math.sin(game.time * 5) * 8;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#0d0a2b';
    for (let i = 0; i < game.lives; i++) { ctx.beginPath(); ctx.arc((i - (game.lives - 1) / 2) * 14, 0, 4.5, 0, TAU); ctx.fill(); }

    for (const p of game.dots) {
      const x = Math.cos(p.a) * p.d;
      const y = Math.sin(p.a) * p.d;
      ctx.strokeStyle = COLORS[p.color];
      ctx.globalAlpha = 0.4;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(Math.cos(p.a) * (p.d + 42), Math.sin(p.a) * (p.d + 42));
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = COLORS[p.color];
      shape(x, y, 10, p.color);
      ctx.fill();
    }
    for (const b of game.bits) {
      ctx.globalAlpha = Math.max(0, b.life * 2);
      ctx.fillStyle = COLORS[b.color];
      ctx.fillRect(b.x - 3, b.y - 3, 6, 6);
    }
    ctx.globalAlpha = 1;
  }

  function loop(now) {
    if (mode !== 'running') return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  function panel(title, text, button) {
    $('panelTitle').textContent = title;
    $('panelText').textContent = text;
    $('go').textContent = button;
    $('panel').hidden = false;
    offer();
    $('go').focus();
  }

  // One second chance per run, only after a game over and only if the player asks for it.
  function offer() {
    $('ad').hidden = !(mode === 'over' && !game.revived && V.canReward());
  }

  async function watchAd() {
    const lost = game;
    $('go').disabled = $('ad').disabled = true;
    const earned = await V.reward();
    $('go').disabled = $('ad').disabled = false;
    if (earned && game === lost && mode === 'over') revive();
    else offer();
  }

  function run() {
    if (mode !== 'paused') reset();
    mode = 'running';
    keys.clear();
    $('panel').hidden = true;
    canvas.focus();
    last = performance.now();
    requestAnimationFrame(loop);
  }

  function pause() {
    if (mode !== 'running') return;
    mode = 'paused';
    panel(TEXT.paused, TEXT.result(num(game.score)), TEXT.resume);
  }

  function end() {
    mode = 'over';
    V.score(game.score);
    draw();
    panel(TEXT.over, TEXT.result(num(game.score)), TEXT.again);
    // The player may still be tapping: don't let a stray tap start an ad.
    $('ad').disabled = true;
    setTimeout(() => { $('ad').disabled = false; }, 800);
  }

  function revive() {
    // The next particle starts where the shield already is, so the return is fair.
    Object.assign(game, { revived: true, lives: 1, dots: [], bits: [], wait: 1, hurt: 0, spawnAngle: game.angle });
    mode = 'paused';
    hud();
    draw();
    panel(TEXT.back, TEXT.result(num(game.score)), TEXT.resume);
  }

  function aim(e) {
    if (mode !== 'running') return;
    const box = canvas.getBoundingClientRect();
    game.angle = Math.atan2(e.clientY - box.top - box.height / 2, e.clientX - box.left - box.width / 2);
  }

  // A short press without much movement switches color; dragging only aims.
  let press = null;
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    canvas.focus();
    canvas.setPointerCapture(e.pointerId);
    press = { x: e.clientX, y: e.clientY, t: performance.now() };
    if (e.pointerType === 'mouse') { aim(e); swap(); press = null; }
  });
  canvas.addEventListener('pointermove', aim);
  canvas.addEventListener('pointerup', (e) => {
    if (!press) return;
    const tap = performance.now() - press.t < 250 && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 12;
    if (tap) swap();
    press = null;
  });
  $('swap').addEventListener('click', swap);
  $('go').addEventListener('click', run);
  $('ad').textContent = TEXT.ad;
  $('ad').addEventListener('click', watchAd);
  addEventListener('keydown', (e) => {
    if (e.code === 'Space' && e.target.tagName !== 'BUTTON') { e.preventDefault(); if (!e.repeat) swap(); }
    else if (e.code === 'KeyP' || e.code === 'Escape') { if (mode === 'running') pause(); else if (mode === 'paused') run(); }
    else keys.add(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  V.onPause(pause);
  new ResizeObserver(resize).observe(canvas);

  reset();
  resize();
  panel(TEXT.title, TEXT.intro, TEXT.start);
  V.onRewardChange(offer);
  V.ready();
})();
