// Interactive invoice review. Without JavaScript the page shows the finished entry instead.
(() => {
  const box = document.getElementById('review'), langs = document.getElementById('langs');
  const status = document.getElementById('review-status'), confirm = document.getElementById('confirm');
  const fields = [...box.querySelectorAll('.fld')], marks = [...box.querySelectorAll('[data-m]')];
  const say = {
    en: { left: (n) => `${n} field${n > 1 ? 's' : ''} left. Not counted yet.`, sum: '8 450,00 + 1 690,00 = 10 140,00. The amounts add up.', some: 'All decided. Rejected fields stay out.', yes: 'Entry confirmed. Now it counts.', part: (n) => `Confirmed with ${n} field${n > 1 ? 's' : ''} left out.`, btn: 'Confirm entry', ok: 'Confirmed' },
    fr: { left: (n) => `${n} champ${n > 1 ? 's' : ''} à décider. Rien n’est encore compté.`, sum: '8 450,00 + 1 690,00 = 10 140,00. Les montants concordent.', some: 'Tout est décidé. Les champs rejetés sont écartés.', yes: 'Écriture validée. Elle compte maintenant.', part: (n) => `Validée, avec ${n} champ${n > 1 ? 's' : ''} écarté${n > 1 ? 's' : ''}.`, btn: 'Valider l’écriture', ok: 'Validée' },
    ar: { left: (n) => `الحقول المتبقية: ${n}`, sum: 'جاهز للتأكيد.', some: 'جاهز للتأكيد.', yes: 'تم تأكيد القيد.', part: () => 'تم تأكيد القيد.', btn: 'تأكيد', ok: 'مؤكد' },
  };
  const state = fields.map((_, i) => (i < 2 ? 1 : 0)); // the first two start accepted, 0 = open, 1 = accepted, 2 = rejected
  let at = 2, lang = document.documentElement.lang === 'fr' ? 'fr' : 'en', confirmed = false;
  const point = (i) => { at = i; marks.forEach((m) => m.classList.toggle('on', m.dataset.m === fields[at].dataset.f)); };
  const draw = () => {
    const t = say[lang], left = state.filter((s) => !s).length, out = state.filter((s) => s === 2).length;
    fields.forEach((f, i) => {
      f.classList.toggle('no', state[i] === 2);
      f.querySelector('.yes').setAttribute('aria-pressed', String(state[i] === 1));
      f.querySelector('.no').setAttribute('aria-pressed', String(state[i] === 2));
    });
    status.textContent = confirmed ? (out ? t.part(out) : t.yes) : left ? t.left(left) : out ? t.some : t.sum;
    confirm.disabled = left > 0 || confirmed; confirm.textContent = confirmed ? t.ok : t.btn; confirm.classList.toggle('ok', confirmed);
    point(at);
  };
  fields.forEach((f, i) => {
    f.addEventListener('mouseenter', () => point(i));
    f.addEventListener('focusin', () => point(i));
    [['.yes', 1], ['.no', 2]].forEach(([sel, v]) => f.querySelector(sel).addEventListener('click', () => {
      state[i] = state[i] === v ? 0 : v; confirmed = false;
      const next = state.indexOf(0); at = next < 0 ? i : next; draw();
    }));
  });
  confirm.addEventListener('click', () => { confirmed = true; draw(); });
  langs.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    lang = b.dataset.l;
    [...langs.children].forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    box.dir = lang === 'ar' ? 'rtl' : 'ltr'; box.querySelector('.entry').lang = lang;
    box.querySelectorAll('[data-ar]').forEach((el) => { el.textContent = el.dataset[lang]; });
    draw();
  });
  box.classList.add('live'); langs.hidden = false; draw();
})();
