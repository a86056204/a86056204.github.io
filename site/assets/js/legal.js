/* Fills in the studio's name and contact address from studio.json. */
const show = (studio) => {
  for (const el of document.querySelectorAll('[data-studio]')) {
    const value = studio[el.dataset.studio] || (el.textContent.includes('[') ? '' : el.textContent);
    if (!value) continue;
    if (el.dataset.studio === 'contactEmail' && value.includes('@')) {
      const link = document.createElement('a');
      link.href = `mailto:${value}`;
      link.textContent = value;
      el.replaceChildren(link);
    } else el.textContent = value;
    el.classList.remove('fill');
  }
};
fetch('studio.json', { cache: 'no-cache' }).then((r) => r.json()).then(show).catch(() => show({}));
