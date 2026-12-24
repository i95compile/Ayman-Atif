// Access migration checker: the page. Reads the form, runs the scoring module and
// shows the result. Everything happens in the browser: answers are not stored,
// sent anywhere or put in the URL.
import { assess } from './access-checker.js';

const form = document.getElementById('checker-form');
const result = document.getElementById('result');
const summary = document.getElementById('error-summary');

const COUNT_FIELDS = ['tables', 'users', 'forms', 'reports'];
const CHOICE_FIELDS = ['largestRows', 'vba', 'linkedTables', 'integrations', 'dataQuality', 'remote'];
const FIELD_LABELS = {
  tables: 'Number of tables', largestRows: 'Rows in the largest table', users: 'People at the same time',
  forms: 'Number of forms', reports: 'Number of reports', vba: 'Macros or VBA', linkedTables: 'Linked tables',
  integrations: 'Other systems', dataQuality: 'Data quality', remote: 'Access away from the office',
};

function readAnswers() {
  const data = new FormData(form);
  const answers = {};
  for (const f of COUNT_FIELDS) {
    const raw = String(data.get(f) ?? '').trim();
    answers[f] = raw === '' ? undefined : Number(raw);
  }
  for (const f of CHOICE_FIELDS) answers[f] = data.get(f) ?? undefined;
  return answers;
}

function inputsFor(field) {
  return COUNT_FIELDS.includes(field) ? [document.getElementById(field)] : [...form.querySelectorAll(`input[name="${field}"]`)];
}

function focusTarget(field) {
  return COUNT_FIELDS.includes(field) ? document.getElementById(field) : form.querySelector(`input[name="${field}"]`);
}

function clearErrors() {
  summary.hidden = true;
  summary.replaceChildren();
  for (const f of [...COUNT_FIELDS, ...CHOICE_FIELDS]) {
    const el = document.getElementById(`${f}-error`);
    el.hidden = true;
    el.textContent = '';
    inputsFor(f).forEach((input) => input.removeAttribute('aria-invalid'));
    document.getElementById(f).closest('.checker-field').classList.remove('has-error');
  }
}

function showErrors(errors) {
  for (const { field, message } of errors) {
    const el = document.getElementById(`${field}-error`);
    el.textContent = message;
    el.hidden = false;
    inputsFor(field).forEach((input) => input.setAttribute('aria-invalid', 'true'));
    document.getElementById(field).closest('.checker-field').classList.add('has-error');
  }
  const heading = document.createElement('p');
  heading.textContent = errors.length === 1 ? 'One answer needs attention:' : `${errors.length} answers need attention:`;
  const list = document.createElement('ul');
  for (const { field } of errors) {
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = FIELD_LABELS[field];
    button.addEventListener('click', () => focusTarget(field).focus());
    li.append(button);
    list.append(li);
  }
  summary.append(heading, list);
  summary.hidden = false;
  summary.focus();
}

function listItems(target, items, render) {
  target.replaceChildren(...items.map((item) => {
    const li = document.createElement('li');
    render(li, item);
    return li;
  }));
}

function showResult(r) {
  document.getElementById('result-level').textContent = r.level.label;
  result.dataset.level = r.level.id;

  const reasons = document.getElementById('result-reasons');
  if (r.reasons.length) listItems(reasons, r.reasons, (li, x) => { li.textContent = x.text.charAt(0).toUpperCase() + x.text.slice(1) + '.'; });
  else listItems(reasons, ['Nothing in your answers adds complexity.'], (li, x) => { li.textContent = x; });

  document.getElementById('result-approach-title').textContent = r.approach.title;
  document.getElementById('result-approach-summary').textContent = r.approach.summary;
  listItems(document.getElementById('result-approach-why'), r.approach.why, (li, x) => { li.textContent = x; });

  const risks = document.getElementById('result-risks');
  risks.replaceChildren(...r.risks.flatMap((risk) => {
    const dt = document.createElement('dt');
    dt.textContent = risk.title;
    const dd = document.createElement('dd');
    dd.textContent = risk.detail;
    return [dt, dd];
  }));

  const checklist = document.getElementById('result-checklist');
  checklist.replaceChildren(...r.checklist.map((group) => {
    const wrap = document.createElement('div');
    wrap.className = 'checker-checklist-group';
    const h = document.createElement('h4');
    h.textContent = group.title;
    const ul = document.createElement('ul');
    ul.className = 'checker-checklist';
    listItems(ul, group.items, (li, x) => { li.textContent = x; });
    wrap.append(h, ul);
    return wrap;
  }));

  result.hidden = false;
  const title = document.getElementById('result-title');
  title.scrollIntoView({ block: 'start' });
  title.focus({ preventScroll: true });
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  clearErrors();
  const r = assess(readAnswers());
  if (r.errors.length) {
    result.hidden = true;
    showErrors(r.errors);
    return;
  }
  showResult(r);
});

form.addEventListener('reset', () => {
  clearErrors();
  result.hidden = true;
});

document.getElementById('print-result').addEventListener('click', () => window.print());
document.getElementById('edit-answers').addEventListener('click', () => {
  document.getElementById('tables').focus();
});
