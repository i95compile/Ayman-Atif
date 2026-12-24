/* Comptara review demo: replays how one invoice is read and reviewed.
   Without this script, or with reduced motion, the finished state stays visible. */
(function () {
  const demo = document.querySelector('[data-review-demo]');
  if (!demo || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const paper = demo.querySelector('.rd-paper');
  const box = demo.querySelector('.rd-box');
  const rows = Array.from(demo.querySelectorAll('.rd-fields li'));
  const check = demo.querySelector('.rd-check');
  const status = demo.querySelector('.rd-status-text');
  const accepted = demo.querySelector('.rd-accepted');
  const toggle = demo.querySelector('.rd-toggle');
  const finalStatus = status.textContent;
  const finalAccepted = accepted.textContent;
  // Pages in other languages set their own wording with data-text-* attributes.
  const t = Object.assign({ reading: 'Reading the scan', checking: 'Checking the totals', waiting: 'Waiting for the accountant', accepted: '{n} of {total} fields accepted', play: 'Play', pause: 'Pause' }, Object.fromEntries(Object.entries(demo.dataset).filter(([k]) => k.startsWith('text')).map(([k, v]) => [k.slice(4).toLowerCase(), v])));
  const acceptedText = (n) => t.accepted.replace('{n}', n).replace('{total}', rows.length);

  let visible = false;
  let paused = false;
  let running = false;

  // Resolves after ms of play time; stays pending while paused or off-screen.
  const wait = (ms) => new Promise((resolve) => {
    let left = ms;
    let last = performance.now();
    const tick = (now) => {
      if (visible && !paused) left -= now - last;
      last = now;
      if (left <= 0) resolve();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  const target = (name) => paper.querySelector('[data-rd="' + name + '"]');

  const moveBox = (el) => {
    const p = paper.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const pad = 4;
    box.style.transform = 'translate(' + (r.left - p.left - pad) + 'px,' + (r.top - p.top - pad) + 'px)';
    box.style.width = r.width + pad * 2 + 'px';
    box.style.height = r.height + pad * 2 + 'px';
    box.classList.add('is-on');
  };

  const reset = () => {
    rows.forEach((row) => row.classList.remove('is-filled', 'is-current', 'is-accepted'));
    check.classList.remove('is-filled');
    paper.querySelectorAll('.is-read').forEach((el) => el.classList.remove('is-read'));
    box.classList.remove('is-on');
    demo.classList.remove('is-done');
    status.textContent = t.reading;
    accepted.textContent = acceptedText(0);
  };

  async function play() {
    running = true;
    demo.classList.add('is-live');
    for (;;) {
      reset();
      await wait(700);
      for (const row of rows) {
        const el = target(row.dataset.field);
        moveBox(el);
        await wait(620);
        rows.forEach((r) => r.classList.remove('is-current'));
        row.classList.add('is-filled', 'is-current');
        el.classList.add('is-read');
        await wait(520);
      }
      rows.forEach((r) => r.classList.remove('is-current'));
      status.textContent = t.checking;
      moveBox(target('totals'));
      await wait(700);
      check.classList.add('is-filled');
      await wait(1100);
      box.classList.remove('is-on');
      status.textContent = t.waiting;
      await wait(600);
      for (let i = 0; i < rows.length; i++) {
        rows[i].classList.add('is-accepted');
        accepted.textContent = acceptedText(i + 1);
        await wait(260);
      }
      demo.classList.add('is-done');
      status.textContent = finalStatus;
      accepted.textContent = finalAccepted;
      await wait(4200);
    }
  }

  toggle.hidden = false;
  toggle.addEventListener('click', () => {
    paused = !paused;
    toggle.textContent = paused ? t.play : t.pause;
  });

  new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
    if (visible && !running) play();
  }, { threshold: 0.35 }).observe(demo);
})();
