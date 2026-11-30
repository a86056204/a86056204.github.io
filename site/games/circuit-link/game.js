(() => {
  'use strict';
  const V = window.UTR;
  const AR = V.lang === 'ar';
  const TEXT = AR
    ? { level: 'المستوى', turns: 'اللفات', reset: 'إعادة', next: 'المستوى التالي', hint: 'اضغط على القطعة لتدويرها. أضئ كل المصابيح.',
        ad: 'شاهد إعلانًا للحصول على تلميح',
        done: (n) => `اكتمل المستوى ${n}`, result: (a, b) => `استخدمت ${a} لفة. أقل عدد ممكن: ${b}.` }
    : { level: 'Level', turns: 'Turns', reset: 'Reset', next: 'Next level', hint: 'Tap a tile to turn it. Light every lamp.',
        ad: 'Watch an ad for a hint',
        done: (n) => `Level ${n} complete`, result: (a, b) => `You used ${a} turns. Fewest possible: ${b}.` };
  const num = new Intl.NumberFormat(AR ? 'ar-EG' : 'en').format;
  document.documentElement.lang = V.lang;
  document.documentElement.dir = AR ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-text]').forEach((el) => { el.textContent = TEXT[el.dataset.text]; });

  const $ = (id) => document.getElementById(id);
  const canvas = $('board');
  const ctx = canvas.getContext('2d');
  // Directions are bits: 0 north, 1 east, 2 south, 3 west.
  const STEP = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const turn = (mask, times = 1) => {
    for (let i = 0; i < times; i++) mask = ((mask << 1) | (mask >> 3)) & 15;
    return mask;
  };
  const degree = (mask) => [0, 1, 2, 3].filter((d) => mask & (1 << d)).length;

  let state;
  let powered = new Set();
  let cursor = 0;
  let showCursor = false;
  const spin = new Map();
  let frame = 0;

  const sizeFor = (level) => Math.min(3 + Math.floor(level / 2), 8);

  function neighbour(i, d, n) {
    const x = (i % n) + STEP[d][0];
    const y = Math.floor(i / n) + STEP[d][1];
    return x < 0 || y < 0 || x >= n || y >= n ? -1 : y * n + x;
  }

  /** Builds a random tree that reaches every tile, with at most three wires per tile. */
  function makeTree(n) {
    for (;;) {
      const masks = new Array(n * n).fill(0);
      const source = Math.floor(n / 2) * n + Math.floor(n / 2);
      const seen = new Set([source]);
      const active = [source];
      while (active.length) {
        const pick = Math.random() < 0.55 ? active.length - 1 : Math.floor(Math.random() * active.length);
        const i = active[pick];
        const free = [0, 1, 2, 3].filter((d) => {
          const j = neighbour(i, d, n);
          return j >= 0 && !seen.has(j);
        });
        if (!free.length || degree(masks[i]) >= 3) { active.splice(pick, 1); continue; }
        const d = free[Math.floor(Math.random() * free.length)];
        const j = neighbour(i, d, n);
        masks[i] |= 1 << d;
        masks[j] |= 1 << ((d + 2) % 4);
        seen.add(j);
        active.push(j);
      }
      if (seen.size === n * n) return { masks, source };
    }
  }

  function flood(tiles, n, source) {
    const lit = new Set([source]);
    const queue = [source];
    while (queue.length) {
      const i = queue.pop();
      for (let d = 0; d < 4; d++) {
        if (!(tiles[i] & (1 << d))) continue;
        const j = neighbour(i, d, n);
        if (j >= 0 && !lit.has(j) && tiles[j] & (1 << ((d + 2) % 4))) { lit.add(j); queue.push(j); }
      }
    }
    return lit;
  }

  function newLevel(level) {
    const n = sizeFor(level);
    const { masks, source } = makeTree(n);
    let tiles;
    do {
      tiles = masks.map((m) => turn(m, Math.floor(Math.random() * 4)));
    } while (flood(tiles, n, source).size === n * n);
    const par = tiles.reduce((sum, t, i) => sum + [0, 1, 2, 3].find((k) => turn(t, k) === masks[i]), 0);
    state = { level, n, source, tiles, start: [...tiles], solution: masks, fixed: [], lamps: masks.map((m, i) => degree(m) === 1 && i !== source), moves: 0, par, done: false };
    cursor = source;
    V.save('progress', state);
    sync();
  }

  function sync() {
    powered = flood(state.tiles, state.n, state.source);
    $('level').textContent = num(state.level);
    $('turns').textContent = num(state.moves);
    $('panel').hidden = !state.done;
    if (state.done) {
      $('panelTitle').textContent = TEXT.done(num(state.level));
      $('panelText').textContent = TEXT.result(num(state.moves), num(state.par));
    }
    canvas.setAttribute('aria-label', `${TEXT.hint} ${num(powered.size)} / ${num(state.n * state.n)}`);
    offer();
    draw();
  }

  /** Tiles that still differ from the solution. Saves made without one get no hints. */
  const wrong = () => (state.solution ? state.tiles.map((_, i) => i).filter((i) => state.tiles[i] !== state.solution[i]) : []);

  function offer() {
    $('ad').hidden = !(state && !state.done && V.canReward() && wrong().length);
  }

  /** Saves the board and notices when it has been solved. */
  function settle() {
    if (flood(state.tiles, state.n, state.source).size === state.n * state.n) {
      state.done = true;
      V.score(state.level);
      setTimeout(() => $('next').focus(), 50);
    }
    V.save('progress', state);
    sync();
  }

  /** Turns one tile the right way and locks it, starting where the power already reaches. */
  function hint() {
    const tiles = wrong();
    const near = (i) => [0, 1, 2, 3].some((d) => powered.has(neighbour(i, d, state.n)));
    const i = tiles.find((t) => powered.has(t)) ?? tiles.find(near) ?? tiles[0];
    if (i === undefined) return;
    state.tiles[i] = state.solution[i];
    state.fixed = [...(state.fixed || []), i];
    spin.set(i, { from: -Math.PI / 2, start: performance.now() });
    settle();
  }

  function rotate(i, direction = 1) {
    if (state.done || state.fixed?.includes(i)) { draw(); return; }
    const times = direction > 0 ? 1 : 3;
    state.tiles[i] = turn(state.tiles[i], times);
    state.moves++;
    spin.set(i, { from: (-Math.PI / 2) * direction, start: performance.now() });
    settle();
  }

  function geometry() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const side = Math.max(60, Math.min(w, h) - 24);
    return { dpr, w, h, side, cell: side / state.n, left: (w - side) / 2, top: (h - side) / 2 };
  }

  function draw() {
    cancelAnimationFrame(frame);
    const { dpr, w, h, cell, left, top } = geometry();
    const now = performance.now();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    let animating = false;
    for (let i = 0; i < state.tiles.length; i++) {
      const x = left + (i % state.n) * cell;
      const y = top + Math.floor(i / state.n) * cell;
      const on = powered.has(i);
      ctx.fillStyle = on ? '#241d68' : '#181348';
      ctx.fillRect(x + 2, y + 2, cell - 4, cell - 4);

      let angle = 0;
      const anim = spin.get(i);
      if (anim) {
        const t = Math.min(1, (now - anim.start) / 130);
        angle = anim.from * (1 - t) ** 2;
        if (t >= 1) spin.delete(i); else animating = true;
      }
      ctx.save();
      ctx.translate(x + cell / 2, y + cell / 2);
      ctx.rotate(angle);
      ctx.strokeStyle = on ? '#d4ff3a' : '#5a50b8';
      ctx.lineWidth = Math.max(4, cell * 0.13);
      ctx.lineCap = 'round';
      ctx.shadowColor = on ? '#d4ff3a' : 'transparent';
      ctx.shadowBlur = on ? cell * 0.22 : 0;
      ctx.beginPath();
      for (let d = 0; d < 4; d++) {
        if (!(state.tiles[i] & (1 << d))) continue;
        ctx.moveTo(0, 0);
        const reach = (cell - ctx.lineWidth) / 2;
        ctx.lineTo(STEP[d][0] * reach, STEP[d][1] * reach);
      }
      ctx.stroke();
      ctx.restore();

      const cx = x + cell / 2;
      const cy = y + cell / 2;
      if (i === state.source) {
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = -Math.PI / 2 + (k * Math.PI) / 3;
          ctx[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * cell * 0.3, cy + Math.sin(a) * cell * 0.3);
        }
        ctx.closePath();
        ctx.fillStyle = '#38e8ff';
        ctx.fill();
        ctx.fillStyle = '#0d0a2b';
        ctx.beginPath();
        [[0.04, -0.2], [-0.12, 0.03], [-0.01, 0.03], [-0.05, 0.2], [0.12, -0.04], [0.01, -0.04]]
          .forEach(([px, py], k) => ctx[k ? 'lineTo' : 'moveTo'](cx + px * cell, cy + py * cell));
        ctx.fill();
      } else if (state.lamps[i]) {
        ctx.beginPath();
        ctx.arc(cx, cy, cell * 0.2, 0, Math.PI * 2);
        ctx.fillStyle = on ? '#fbffe0' : '#181348';
        ctx.strokeStyle = on ? '#d4ff3a' : '#7a70d6';
        ctx.lineWidth = Math.max(2, cell * 0.06);
        ctx.shadowColor = '#d4ff3a';
        ctx.shadowBlur = on ? cell * 0.45 : 0;
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;
      }
      if (state.fixed?.includes(i)) {
        // Locked by a hint: a corner mark.
        ctx.fillStyle = '#38e8ff';
        ctx.beginPath();
        ctx.moveTo(x + 4, y + 4);
        ctx.lineTo(x + 4 + cell * 0.2, y + 4);
        ctx.lineTo(x + 4, y + 4 + cell * 0.2);
        ctx.fill();
      }
      if (showCursor && i === cursor) {
        ctx.strokeStyle = '#38e8ff';
        ctx.lineWidth = 3;
        ctx.strokeRect(x + 3, y + 3, cell - 6, cell - 6);
      }
    }
    if (animating) frame = requestAnimationFrame(draw);
  }

  canvas.addEventListener('pointerdown', (e) => {
    const { cell, left, top } = geometry();
    const box = canvas.getBoundingClientRect();
    const x = Math.floor((e.clientX - box.left - left) / cell);
    const y = Math.floor((e.clientY - box.top - top) / cell);
    if (x < 0 || y < 0 || x >= state.n || y >= state.n) return;
    e.preventDefault();
    canvas.focus();
    showCursor = false;
    cursor = y * state.n + x;
    rotate(cursor, e.button === 2 || e.shiftKey ? -1 : 1);
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('keydown', (e) => {
    const d = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 }[e.key];
    if (d !== undefined) {
      e.preventDefault();
      showCursor = true;
      const j = neighbour(cursor, d, state.n);
      if (j >= 0) cursor = j;
      draw();
    } else if ((e.key === ' ' || e.key === 'Enter') && e.target.tagName !== 'BUTTON') {
      e.preventDefault();
      showCursor = true;
      rotate(cursor, e.shiftKey ? -1 : 1);
    }
  });
  $('reset').addEventListener('click', () => {
    state.tiles = [...state.start];
    // Hints already earned stay in place.
    for (const i of state.fixed || []) state.tiles[i] = state.solution[i];
    state.moves = 0;
    state.done = false;
    spin.clear();
    V.save('progress', state);
    sync();
  });
  $('next').addEventListener('click', () => { newLevel(state.level + 1); canvas.focus(); });
  $('ad').textContent = TEXT.ad;
  $('ad').addEventListener('click', async () => {
    const board = state;
    $('ad').disabled = true;
    const earned = await V.reward();
    $('ad').disabled = false;
    if (earned && state === board && !state.done) hint();
    else offer();
    canvas.focus();
  });
  new ResizeObserver(() => state && draw()).observe(canvas);

  const saved = V.load('progress', null);
  if (saved && Array.isArray(saved.tiles) && saved.tiles.length === saved.n * saved.n) {
    state = saved;
    cursor = state.source;
    sync();
  } else {
    newLevel(1);
  }
  canvas.focus();
  V.onRewardChange(offer);
  V.ready();
})();
