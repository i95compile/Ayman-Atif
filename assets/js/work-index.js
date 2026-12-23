/* Work page: a preview of the hovered project follows the cursor.
   Mouse devices only. Touch and keyboard users get the plain list. */
(function () {
  const list = document.querySelector('[data-work-index]');
  const preview = document.querySelector('.work-preview');
  if (!list || !preview || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const items = {};
  preview.querySelectorAll('.wp-item').forEach((el) => { items[el.dataset.preview] = el; });

  const w = preview.offsetWidth;
  const h = preview.offsetHeight;
  let x = 0, y = 0, tx = 0, ty = 0, tilt = 0;
  let frame = 0;
  let current = null;

  const render = () => {
    const ease = still ? 1 : 0.16;
    const dx = tx - x;
    x += dx * ease;
    y += (ty - y) * ease;
    tilt += ((still ? 0 : Math.max(-7, Math.min(7, dx * 0.06))) - tilt) * 0.2;
    preview.style.transform = 'translate3d(' + (x - w / 2) + 'px,' + (y - h / 2) + 'px,0) rotate(' + tilt.toFixed(2) + 'deg)';
    frame = Math.abs(dx) > 0.3 || Math.abs(ty - y) > 0.3 || Math.abs(tilt) > 0.05 ? requestAnimationFrame(render) : 0;
  };

  const kick = () => { if (!frame) frame = requestAnimationFrame(render); };

  const show = (name) => {
    if (current === name) return;
    if (current && items[current]) items[current].classList.remove('is-active');
    current = name;
    if (items[name]) items[name].classList.add('is-active');
  };

  list.addEventListener('pointermove', (e) => {
    const link = e.target.closest('a[data-preview]');
    // Keep the preview right of the row's text so it never covers the title being read.
    let left = e.clientX + 28;
    if (link) {
      const name = link.querySelector('.wi-name').getBoundingClientRect();
      const desc = link.querySelector('.wi-desc').getBoundingClientRect();
      left = Math.max(left, Math.max(name.right, desc.right) + 32);
    }
    left = Math.min(left, window.innerWidth - w - 16);
    tx = left + w / 2;
    ty = e.clientY;
    if (!preview.classList.contains('is-visible')) { x = tx; y = ty; }
    if (link) { show(link.dataset.preview); preview.classList.add('is-visible'); }
    kick();
  });

  list.addEventListener('pointerleave', () => {
    preview.classList.remove('is-visible');
    if (current && items[current]) items[current].classList.remove('is-active');
    current = null;
  });

  // Hide when the page scrolls under a still cursor, so the preview never sits over the wrong row.
  window.addEventListener('scroll', () => { if (current) list.dispatchEvent(new PointerEvent('pointerleave')); }, { passive: true });
})();
