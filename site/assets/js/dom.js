/* Small DOM helpers. Text is always set as text, never parsed as HTML. */

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'text') el.textContent = value;
    else if (key === 'data') Object.assign(el.dataset, value);
    else if (key === 'vars') for (const [name, v] of Object.entries(value)) el.style.setProperty(name, v);
    else if (key.startsWith('on')) el.addEventListener(key.slice(2).toLowerCase(), value);
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

export function s(tag, attrs = {}, ...children) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  el.append(...children);
  return el;
}

const ICONS = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  download: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  sliders: 'M4 7h10M18 7h2M4 17h4M12 17h8M14 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0M8 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  play: 'M7 4l13 8-13 8z',
  pause: 'M6 5h4v14H6zM14 5h4v14h-4z',
  refresh: 'M20 11a8 8 0 0 0-14-5L4 8M4 3v5h5M4 13a8 8 0 0 0 14 5l2-2M20 21v-5h-5',
  restart: 'M5 12a7 7 0 1 0 2-5M5 3v5h5',
  heart: 'M12 20s-8-5-8-11a4.4 4.4 0 0 1 8-2.600A4.400 4.400 0 0 1 20 9c0 6-8 11-8 11z',
  share: 'M12 15V3M8 7l4-4 4 4M5 12v8h14v-8',
  info: 'M12 11v6M12 7v1M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z',
  close: 'M6 6l12 12M18 6L6 18',
  back: 'M15 5l-7 7 7 7',
  expand: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  shrink: 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
  check: 'M5 13l4 4L19 7',
  wrench: 'M20.500 7.500a5 5 0 0 1-6.800 4.700L6.500 19.500a2.100 2.100 0 0 1-3-3l7.300-7.200A5 5 0 0 1 17 3l-3 3.500 1 2.500 2.500 1z',
  bolt: 'M13 2L4 14h6l-1 8 9-12h-6z',
  search: 'M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14zM16 16l4.500 4.500',
  clock: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 7v5l3 2',
};
const SOLID = new Set(['play', 'pause', 'bolt']);

export function icon(name, extra = '') {
  return s('svg', { viewBox: '0 0 24 24', class: `icon ${SOLID.has(name) ? 'icon-solid' : ''} ${extra}`.trim(), 'aria-hidden': 'true', focusable: 'false' },
    s('path', { d: ICONS[name] }));
}

/** An image that falls back through a list of addresses, then to the brand mark. */
export function cover(sources, alt = '') {
  // The single-file preview carries the mark inside itself.
  const mark = window.UTR_PREVIEW?.mark || 'assets/brand/mark.svg';
  const queue = [...sources, mark];
  const img = h('img', { alt, decoding: 'async', draggable: 'false' });
  const next = () => {
    const src = queue.shift();
    if (!src) return;
    img.classList.toggle('is-fallback', src === mark);
    img.src = src;
  };
  img.addEventListener('error', next);
  next();
  return img;
}
