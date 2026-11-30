(() => {
  'use strict';
  const V = window.UTR;
  const AR = V.lang === 'ar';
  const TEXT = AR
    ? { score: 'النقاط', best: 'الأفضل', pause: 'إيقاف مؤقت', hint: 'اضغط للقفز، واضغط مرة ثانية في الهواء لقفزة مزدوجة.',
        title: 'عدّاء الشرارة', intro: 'اقفز فوق المقاومات والأسلاك المقطوعة، واجمع الشحنات.', start: 'ابدأ',
        paused: 'متوقف مؤقتًا', resume: 'أكمل', over: 'انقطع التيار', result: (n) => `نقاطك: ${n}`, again: 'العب مرة أخرى',
        ad: 'شاهد إعلانًا لتكمل اللعب', back: 'عاد التيار' }
    : { score: 'Score', best: 'Best', pause: 'Pause', hint: 'Tap to jump. Tap again in the air to double jump.',
        title: 'Spark Run', intro: 'Jump the resistors and broken wires, and collect charges.', start: 'Start',
        paused: 'Paused', resume: 'Resume', over: 'Power cut', result: (n) => `You scored ${n}.`, again: 'Play again',
        ad: 'Watch an ad to continue', back: 'Power restored' };
  const num = new Intl.NumberFormat(AR ? 'ar-EG' : 'en').format;
  document.documentElement.lang = V.lang;
  document.documentElement.dir = AR ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-text]').forEach((el) => { el.textContent = TEXT[el.dataset.text]; });

  const $ = (id) => document.getElementById(id);
  const canvas = $('stage');
  const ctx = canvas.getContext('2d');
  const H = 540;
  const FLOOR = 390;
  const R = 17;
  const GRAVITY = 2400;

  let W = 960;
  let scale = 1;
  let offsetY = 0;
  let mode = 'ready';
  let game;
  let best = V.load('best', 0);
  let last = 0;

  const rand = (a, b) => a + Math.random() * (b - a);

  function reset() {
    game = { y: FLOOR - R, vy: 0, jumps: 0, speed: 340, distance: 0, bonus: 0, things: [], next: W + 160, trail: [], falling: false, time: 0, revived: false };
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    scale = Math.min(h / H, w / 520);
    W = w / scale;
    offsetY = (h - H * scale) / 2;
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, dpr * offsetY);
    draw();
  }

  const score = () => Math.floor(game.distance / 24) + game.bonus;
  const spriteX = () => Math.min(180, W * 0.2);

  function spawn() {
    const x = game.next;
    let width;
    if (Math.random() < 0.32 && game.distance > 900) {
      width = rand(90, Math.min(200, game.speed * 0.4));
      game.things.push({ type: 'gap', x, w: width });
    } else {
      width = rand(38, 76);
      game.things.push({ type: 'block', x, w: width, h: rand(34, 74) });
    }
    if (Math.random() < 0.65) {
      game.things.push({ type: 'charge', x: x + width / 2, y: FLOOR - rand(125, 205), got: false });
    }
    // Leave at least one full jump of clear wire after every obstacle.
    game.next = x + width + game.speed * rand(0.86, 1.45);
  }

  function jump() {
    if (mode !== 'running' || game.falling || game.jumps >= 2) return;
    game.vy = game.jumps === 0 ? -820 : -690;
    game.jumps++;
  }

  function update(dt) {
    game.time += dt;
    game.speed = Math.min(760, game.speed + 7 * dt);
    const move = game.speed * dt;
    game.distance += move;
    game.next -= move;
    for (const thing of game.things) thing.x -= move;
    game.things = game.things.filter((t) => t.x + (t.w || 40) > -40);
    while (game.next < W + 200) spawn();

    const x = spriteX();
    const overGap = game.things.some((t) => t.type === 'gap' && x > t.x + 6 && x < t.x + t.w - 6);
    game.vy += GRAVITY * dt;
    game.y += game.vy * dt;
    if (!game.falling && game.y >= FLOOR - R) {
      if (overGap) {
        game.falling = true;
      } else {
        game.y = FLOOR - R;
        game.vy = 0;
        game.jumps = 0;
      }
    }
    if (game.y > H + 40) return end();

    for (const t of game.things) {
      if (t.type === 'block') {
        const nx = Math.max(t.x, Math.min(x, t.x + t.w));
        const ny = Math.max(FLOOR - t.h, Math.min(game.y, FLOOR));
        if (Math.hypot(x - nx, game.y - ny) < R - 4) return end();
      } else if (t.type === 'charge' && !t.got && Math.hypot(x - t.x, game.y - t.y) < R + 16) {
        t.got = true;
        game.bonus += 25;
      }
    }
    game.trail.unshift({ x, y: game.y + rand(-5, 5) });
    if (game.trail.length > 16) game.trail.pop();
    for (const p of game.trail) p.x -= move * 0.55;
    $('score').textContent = num(score());
  }

  function draw() {
    if (!game) return;
    const top = -offsetY / scale;
    const bottom = H + offsetY / scale;
    ctx.fillStyle = '#0d0a2b';
    ctx.fillRect(0, top, W, bottom - top);

    // Distant pylons move slower than the wire to suggest depth.
    ctx.strokeStyle = '#241d63';
    ctx.lineWidth = 3;
    const spacing = 270;
    for (let px = -((game.distance * 0.25) % spacing); px < W + spacing; px += spacing) {
      ctx.beginPath();
      ctx.moveTo(px, FLOOR);
      ctx.lineTo(px + 34, 130);
      ctx.lineTo(px + 68, FLOOR);
      ctx.moveTo(px + 8, 175);
      ctx.lineTo(px + 60, 175);
      ctx.moveTo(px + 16, 130);
      ctx.lineTo(px + 52, 130);
      ctx.moveTo(px + 11, 330);
      ctx.lineTo(px + 52, 250);
      ctx.lineTo(px + 17, 250);
      ctx.lineTo(px + 57, 330);
      ctx.stroke();
    }

    // The wire, broken wherever there is a gap.
    const gaps = game.things.filter((t) => t.type === 'gap').sort((a, b) => a.x - b.x);
    ctx.strokeStyle = '#7c5cff';
    ctx.lineWidth = 6;
    ctx.shadowColor = '#7c5cff';
    ctx.shadowBlur = 14;
    let from = 0;
    for (const gap of [...gaps, { x: W, w: 0 }]) {
      if (gap.x > from) {
        ctx.beginPath();
        ctx.moveTo(from, FLOOR);
        ctx.lineTo(Math.min(gap.x, W), FLOOR);
        ctx.stroke();
      }
      from = Math.max(from, gap.x + gap.w);
    }
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ff4fd8';
    for (const gap of gaps) {
      for (const edge of [gap.x, gap.x + gap.w]) {
        ctx.beginPath();
        ctx.arc(edge, FLOOR, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (const t of game.things) {
      if (t.type === 'block') {
        const y = FLOOR - t.h;
        ctx.fillStyle = '#3a1550';
        ctx.fillRect(t.x, y, t.w, t.h);
        ctx.strokeStyle = '#ff4fd8';
        ctx.lineWidth = 4;
        ctx.strokeRect(t.x, y, t.w, t.h);
        ctx.beginPath();
        for (let i = 0; i <= 6; i++) {
          const zx = t.x + 6 + ((t.w - 12) * i) / 6;
          const zy = y + t.h / 2 + (i % 2 ? -9 : 9);
          ctx[i ? 'lineTo' : 'moveTo'](zx, zy);
        }
        ctx.stroke();
      } else if (t.type === 'charge' && !t.got) {
        ctx.fillStyle = '#38e8ff';
        ctx.shadowColor = '#38e8ff';
        ctx.shadowBlur = 18;
        ctx.beginPath();
        ctx.moveTo(t.x, t.y - 15);
        ctx.lineTo(t.x + 12, t.y);
        ctx.lineTo(t.x, t.y + 15);
        ctx.lineTo(t.x - 12, t.y);
        ctx.fill();
        ctx.shadowBlur = 0;
      }
    }

    game.trail.forEach((p, i) => {
      ctx.fillStyle = `rgb(212 255 58 / ${0.45 * (1 - i / game.trail.length)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, R * (1 - i / (game.trail.length + 2)), 0, Math.PI * 2);
      ctx.fill();
    });
    const x = spriteX();
    ctx.fillStyle = '#fbffe0';
    ctx.shadowColor = '#d4ff3a';
    ctx.shadowBlur = 30;
    ctx.beginPath();
    ctx.arc(x, game.y, R * 0.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#d4ff3a';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 5; i++) {
      const a = game.time * 9 + i * 1.256;
      const len = R + 6 + Math.sin(game.time * 23 + i * 2) * 6;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * R * 0.7, game.y + Math.sin(a) * R * 0.7);
      ctx.lineTo(x + Math.cos(a + 0.3) * len, game.y + Math.sin(a + 0.3) * len);
      ctx.stroke();
    }
  }

  function loop(now) {
    if (mode !== 'running') return;
    // Small fixed steps keep collisions reliable when a frame is slow.
    let dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    while (dt > 0 && mode === 'running') {
      const step = Math.min(dt, 1 / 120);
      update(step);
      dt -= step;
    }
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
    $('panel').hidden = true;
    $('score').textContent = num(score());
    canvas.focus();
    last = performance.now();
    requestAnimationFrame(loop);
  }

  function pause() {
    if (mode !== 'running') return;
    mode = 'paused';
    panel(TEXT.paused, TEXT.result(num(score())), TEXT.resume);
  }

  function end() {
    mode = 'over';
    const final = score();
    if (final > best) { best = final; V.save('best', best); }
    V.score(final);
    $('best').textContent = num(best);
    draw();
    panel(TEXT.over, TEXT.result(num(final)), TEXT.again);
    // The player may still be tapping: don't let a stray tap start an ad.
    $('ad').disabled = true;
    setTimeout(() => { $('ad').disabled = false; }, 800);
  }

  function revive() {
    Object.assign(game, { revived: true, y: FLOOR - R, vy: 0, jumps: 0, falling: false, things: [], trail: [], next: W + 160, speed: Math.max(340, game.speed * 0.85) });
    mode = 'paused';
    draw();
    panel(TEXT.back, TEXT.result(num(score())), TEXT.resume);
  }

  $('go').addEventListener('click', run);
  $('ad').textContent = TEXT.ad;
  $('ad').addEventListener('click', watchAd);
  $('pause').addEventListener('click', () => (mode === 'paused' ? run() : pause()));
  canvas.addEventListener('pointerdown', (e) => { e.preventDefault(); canvas.focus(); jump(); });
  addEventListener('keydown', (e) => {
    if (['Space', 'ArrowUp', 'KeyW'].includes(e.code) && e.target.tagName !== 'BUTTON') {
      e.preventDefault();
      if (!e.repeat) jump();
    } else if (e.code === 'KeyP' || e.code === 'Escape') {
      if (mode === 'running') pause(); else if (mode === 'paused') run();
    }
  });
  V.onPause(pause);
  new ResizeObserver(resize).observe(canvas);

  reset();
  resize();
  $('score').textContent = num(0);
  $('best').textContent = num(best);
  panel(TEXT.title, TEXT.intro, TEXT.start);
  V.onRewardChange(offer);
  V.ready();
})();
