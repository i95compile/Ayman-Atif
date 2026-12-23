/* Comptara case study: the pinned screenshot follows the feature being read.
   Wide screens only. On phones the screens are a swipeable strip and this does nothing. */
(function () {
  const grid = document.querySelector('[data-pin]');
  if (!grid) return;

  const wide = window.matchMedia('(min-width: 901px)');
  const items = Array.from(grid.querySelectorAll('.pin-list li'));
  const shots = Array.from(grid.querySelectorAll('.pin-shot'));
  let observer = null;

  const setCurrent = (li) => {
    items.forEach((item) => item.classList.toggle('is-current', item === li));
    // Features without their own screen keep the last one shown.
    const key = li.dataset.shot;
    if (key) shots.forEach((shot) => shot.classList.toggle('is-active', shot.dataset.shot === key));
  };

  const start = () => {
    grid.classList.add('is-live');
    setCurrent(items[0]);
    // A thin band across the middle of the viewport decides which feature is current.
    observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => { if (entry.isIntersecting) setCurrent(entry.target); });
    }, { rootMargin: '-45% 0px -45% 0px' });
    items.forEach((item) => observer.observe(item));
  };

  const stop = () => {
    if (observer) observer.disconnect();
    observer = null;
    grid.classList.remove('is-live');
  };

  const sync = () => (wide.matches ? start() : stop());
  sync();
  wide.addEventListener('change', () => { stop(); sync(); });
})();
