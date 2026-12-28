// Demos on the homepage and some inner pages. Each one runs only where its markup exists, and the
// pages are complete without it: every table and result is already in the HTML.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const $ = (id) => document.getElementById(id);
  const seen = (el, cb) => new IntersectionObserver((e) => cb(e[e.length - 1].isIntersecting), { rootMargin: '80px' }).observe(el);

  // 1. Homepage hero: loose values fly out of a pile and land as rows of a table.
  const hero = (cv) => {
    const g = cv.getContext('2d');
  const HEADS = ['Invoice', 'Client', 'Amount', 'Date'], PAINT = ['#FFFFFF', '#F6B914', '#74DFB0', '#8FC5FF'];
  const NAMES = ['Nelson LLC', 'Zavala LLC', 'Bentley', 'Gibson Inc', 'Holden PLC', 'Ward-Carr', 'Brock', 'Vega Inc'];
  const SUMS = ['1787.37', '6983.07', '4340.95', '3236.46', '6005.80', '3112.59', '2501.84', '892.22'];
  const DAYS = ['11/06', '01/08', '16/04', '29/07', '29/11', '11/07', '25/12', '10/06'];
  const rnd = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const mod = (r, n) => ((r % n) + n) % n;
  const value = (r, c) => c === 0 ? 'INV-' + (100 + mod(r, 900)) : [NAMES, SUMS, DAYS][c - 1][mod(r, 8)];
  let W = 0, H = 0;
  const size = () => {
    const d = Math.min(devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * d); cv.height = Math.round(H * d); g.setTransform(d, 0, 0, d, 0, 0);
  };
  const paint = (t) => {
    g.clearRect(0, 0, W, H);
    const small = W < 700, cols = small ? 3 : 4, side = Math.max(20, (W - 1240) / 2, W * 0.03);
    const gw = small ? W * 0.64 : Math.min(W * 0.5, 640), gx = W - side - gw, cw = gw / cols;
    const rh = small ? 34 : 46, top = 14, inset = small ? 7 : 14, body = H - top - rh;
    const rowT = 1.15, fly = 1.5, wait = 6, scroll = t / rowT, last = Math.floor(scroll) + 1, flying = [];
    g.textBaseline = 'middle'; g.font = `600 ${small ? 12 : 15.5}px Inter, Arial, sans-serif`;
    const card = (x, y, a, s, r, c, al) => {
      g.save(); g.globalAlpha = al; g.translate(x + cw / 2, y + rh / 2); g.rotate(a); g.scale(s, s);
      if (Math.abs(a) > 0.004) { g.fillStyle = 'rgba(3,28,21,.35)'; g.fillRect(-cw / 2 + 5, -rh / 2 + 7, cw - 3, rh - 3); }
      g.fillStyle = PAINT[c]; g.fillRect(-cw / 2, -rh / 2, cw - 3, rh - 3);
      g.fillStyle = '#11130F'; g.fillText(value(r, c), -cw / 2 + inset, 0); g.restore();
    };
    g.save(); g.beginPath(); g.rect(0, top + rh, W, body); g.clip();
    for (let r = last - Math.ceil(body / rh) - 2; r <= last + Math.ceil((wait + fly) / rowT) + 1; r++) {
      for (let c = 0; c < cols; c++) {
        const n = r * 7 + c * 13, land = (r - 0.2) * rowT + rnd(n + 5) * 0.8;
        const p = (t - land + fly) / fly, y = top + rh + body - rh * 1.15 - (scroll - r) * rh;
        if (p < 1) flying.push([r, c, n, p, y, land]); else if (y > top - rh) card(gx + c * cw, y, 0, 1, r, c, 1);
      }
    }
    g.restore();
    const px = small ? -8 : side * 0.6, pw = Math.max(60, gx - px - cw * (small ? 0.55 : 1.05));
    flying.sort((a, b) => b[5] - a[5]).forEach(([r, c, n, p, ty, land]) => {
      const al = Math.max(0, Math.min(1, (t - land + fly + wait) / 1.2));
      if (!al) return;
      const mx = px + rnd(n + 1) * pw + Math.sin(t * 0.5 + n) * 7;
      const my = top + 18 + rnd(n + 2) * (H - rh - 60) + Math.cos(t * 0.42 + n * 2) * 7;
      const ma = (rnd(n + 3) - 0.5) * 1.5 + Math.sin(t * 0.35 + n) * 0.07;
      const q = p <= 0 ? 0 : p < 0.5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2, arc = Math.sin(q * Math.PI);
      card(mx + (gx + c * cw - mx) * q, my + (ty - my) * q - arc * 46, ma * (1 - q), 1 + arc * 0.08, r, c, al);
    });
    g.fillStyle = '#11130F'; g.fillRect(gx, top, cw * cols - 3, rh - 3);
    g.fillStyle = '#FFFFFF';
    for (let c = 0; c < cols; c++) g.fillText(HEADS[c], gx + c * cw + inset, top + rh / 2 - 1);
  };
  let raf = 0, inView = true, clock = 20, prev = 0;
  const loop = (n) => { clock += Math.min((n - prev) / 1000, 0.05); prev = n; paint(clock); raf = requestAnimationFrame(loop); };
  const run = () => { cancelAnimationFrame(raf); if (inView && !reduce.matches) { prev = performance.now(); raf = requestAnimationFrame(loop); } else paint(clock); };
  size(); run();
  new ResizeObserver(() => { size(); paint(clock); }).observe(cv);
  seen(cv, (v) => { inView = v; run(); });
  reduce.addEventListener('change', run);
  if (document.fonts) document.fonts.load('600 15px Inter').then(() => paint(clock));
  };
  if ($('sorter')) hero($('sorter'));

  // 2. Comptara replay.
  const replay = (box) => {
    const btn = $('replay-toggle'), status = $('replay-status'), done = status.textContent;
    const marks = [...box.querySelectorAll('[data-m]')], tags = [...box.querySelectorAll('.tag')];
    let step = 6, playing = !reduce.matches, visible = false;
    const draw = () => {
      marks.forEach((m) => { const i = +m.dataset.m; m.classList.toggle('on', i === step); m.classList.toggle('ok', i < step); });
      tags.forEach((t, i) => { t.className = 'tag' + (i < step ? '' : i === step ? ' on' : ' wait'); t.textContent = i < step ? 'Accepted' : i === step ? 'Checking' : 'Waiting'; });
      status.textContent = step > 5 ? done : `${step} of 6 fields accepted. Nothing is counted yet.`;
    };
    const label = () => { btn.textContent = playing ? 'Pause' : 'Play'; };
    btn.hidden = false; label(); draw(); seen(box, (v) => { visible = v; });
    btn.addEventListener('click', () => { playing = !playing; label(); });
    reduce.addEventListener('change', () => { playing = !reduce.matches; if (reduce.matches) { step = 6; draw(); } label(); });
    setInterval(() => { if (playing && visible && !document.hidden) { step = (step + 1) % 10; draw(); } }, 850);
  };
  if ($('replay')) replay($('replay'));

  // 3. InvoiceFlow row marker.
  const marker = (sheet) => {
    const rows = [...sheet.querySelectorAll('.inv:not(.h)')];
    let row = 0, visible = false;
    const draw = () => rows.forEach((r, i) => r.classList.toggle('on', i === row));
    draw(); seen(sheet, (v) => { visible = v; });
    setInterval(() => { if (visible && !document.hidden && !reduce.matches) { row = (row + 1) % rows.length; draw(); } }, 1700);
  };
  if ($('invoices')) marker($('invoices'));

  // 4. Postcode tabs.
  const AREAS = { M: ['M1 1AA', 'M4 2BB', 'M8 3DD', 'M14 4EE', 'M20 5FF'], B: ['B1 1AA', 'B5 2BB', 'B9 3DD', 'B15 4EE', 'B23 5FF'], E: ['E1 1AA', 'E2 2BB', 'E3 3DD', 'E8 4EE', 'E14 5FF'], LS: ['LS1 1AA', 'LS4 2BB', 'LS7 3DD', 'LS11 4EE', 'LS15 5FF'] };
  const TRADES = [['BUILDERS', 'Domestic buildings'], ['ROOFING', 'Roofing'], ['JOINERY', 'Joinery'], ['ELECTRICAL', 'Electrical'], ['PLASTERING', 'Plastering'], ['PLUMBING', 'Plumbing'], ['PAINTING', 'Painting']];
  if (!$('areas')) return;
  const tabs = [...$('areas').children], cells = [...$('companies').children];
  tabs.forEach((tab, k) => tab.addEventListener('click', () => {
    tabs.forEach((t) => t.setAttribute('aria-pressed', String(t === tab)));
    AREAS[tab.textContent].forEach((code, i) => {
      const [name, trade] = TRADES[(i + k * 2) % 7], c = cells[i].children;
      c[0].textContent = `${['EXAMPLE', 'SAMPLE', 'DEMO'][(i + k * 2) % 3]} ${name} LTD`; c[1].textContent = code; c[2].textContent = trade;
    });
  }));
})();
