// Unit tests for the Access migration checker's scoring module.
// Run from the repository root: node --test "scripts/*.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import { assess, validate, score, levelFor, POINTS, LEVELS } from '../assets/js/access-checker.js';

const base = {
  tables: 8, users: 3, forms: 5, reports: 4,
  largestRows: 'under-10k', vba: 'none', linkedTables: 'none',
  integrations: 'none', dataQuality: 'clean', remote: 'none',
};
const at = (overrides) => ({ ...base, ...overrides });

test('validate rejects missing, negative and fractional counts and unknown choices', () => {
  assert.deepEqual(validate(base), []);
  const errors = validate(at({ tables: 0, users: 2.5, forms: -1, reports: undefined, vba: 'lots', remote: undefined }));
  assert.deepEqual(errors.map((e) => e.field).sort(), ['forms', 'remote', 'reports', 'tables', 'users', 'vba']);
  assert.ok(assess(at({ tables: 0 })).errors.length > 0);
});

test('zero forms and reports are valid', () => {
  assert.deepEqual(validate(at({ forms: 0, reports: 0 })), []);
});

test('band edges score as documented', () => {
  const pts = (o) => Object.fromEntries(score(at(o)));
  assert.equal(pts({ tables: 10 }).tables, 0);
  assert.equal(pts({ tables: 11 }).tables, 1);
  assert.equal(pts({ tables: 80 }).tables, 2);
  assert.equal(pts({ tables: 81 }).tables, 3);
  assert.equal(pts({ users: 5 }).users, 0);
  assert.equal(pts({ users: 6 }).users, 1);
  assert.equal(pts({ reports: 31 }).reports, 2);
});

test('level boundaries', () => {
  assert.equal(levelFor(0).id, 'low');
  assert.equal(levelFor(5).id, 'low');
  assert.equal(levelFor(6).id, 'moderate');
  assert.equal(levelFor(11).id, 'moderate');
  assert.equal(levelFor(12).id, 'high');
  assert.equal(levelFor(18).id, 'high');
  assert.equal(levelFor(19).id, 'very-high');
});

test('maximum possible score is very high and every choice has points', () => {
  const max = Object.values(POINTS).reduce((s, p) => s + (Array.isArray(p) ? p.at(-1)[1] : Math.max(...Object.values(p))), 0);
  assert.equal(max, 28);
  assert.equal(levelFor(max).id, LEVELS.at(-1).id);
});

test('a small, clean, single-office database can stay on Access', () => {
  const r = assess(base);
  assert.equal(r.level.id, 'low');
  assert.equal(r.total, 0);
  assert.equal(r.approach.id, 'stay');
  assert.deepEqual(r.reasons, []);
  assert.equal(r.risks[0].title, 'Few obvious risks');
  assert.equal(r.checklist[1].title, 'Making Access safer');
});

test('many forms and reports with no remote need: move the data, keep the screens', () => {
  const r = assess(at({ users: 15, forms: 40, reports: 25, largestRows: '100k-1m', vba: 'some' }));
  assert.equal(r.approach.id, 'data-only');
  assert.ok(r.checklist[1].items.some((i) => i.startsWith('Relink the Access front end')));
});

test('remote staff, light logic: Power Apps', () => {
  const r = assess(at({ remote: 'staff', users: 8, forms: 6, reports: 6, largestRows: '10k-100k' }));
  assert.equal(r.approach.id, 'power-apps');
  assert.ok(r.checklist[1].items.some((i) => i.includes('Power Apps plan')));
});

test('outside users or live integrations: custom web app', () => {
  assert.equal(assess(at({ remote: 'outside' })).approach.id, 'custom');
  assert.equal(assess(at({ integrations: 'live' })).approach.id, 'custom');
  const r = assess(at({ remote: 'outside' }));
  assert.ok(r.risks.some((x) => x.title === 'Permissions for outside users'));
  assert.ok(r.checklist[1].items.some((i) => i.startsWith('Design roles')));
});

test('remote staff with heavy VBA goes to custom, not Power Apps', () => {
  const r = assess(at({ remote: 'staff', vba: 'heavy', forms: 5, reports: 5 }));
  assert.notEqual(r.approach.id, 'power-apps');
});

test('reasons are sorted by points and describe the answers', () => {
  const r = assess(at({ vba: 'heavy', tables: 12, dataQuality: 'messy' }));
  assert.deepEqual(r.reasons.map((x) => x.field), ['vba', 'dataQuality', 'tables']);
  assert.match(r.reasons[2].text, /^12 tables/);
});

test('"not sure" answers add points, a risk and a step to find out', () => {
  const r = assess(at({ largestRows: 'unknown', vba: 'unknown', dataQuality: 'unknown' }));
  assert.equal(r.total, 1 + 2 + 2);
  assert.ok(r.risks.some((x) => x.title === 'Unknowns' && x.detail.startsWith('3 answers')));
  assert.ok(r.checklist[0].items.some((i) => i.startsWith('Find the largest tables')));
  assert.ok(r.checklist[0].items.some((i) => i.includes('VBA module')));
});

test('worst case is very high with a custom web app and no stay advice', () => {
  const r = assess({ tables: 200, users: 80, forms: 150, reports: 60, largestRows: 'over-1m', vba: 'heavy', linkedTables: 'many', integrations: 'live', dataQuality: 'messy', remote: 'outside' });
  assert.equal(r.total, 28);
  assert.equal(r.level.id, 'very-high');
  assert.equal(r.approach.id, 'custom');
  assert.ok(r.approach.why.length >= 2);
});

test('every result has why, risks and three checklist groups with items', () => {
  const choices = { largestRows: Object.keys(POINTS.largestRows), vba: Object.keys(POINTS.vba), remote: Object.keys(POINTS.remote), integrations: Object.keys(POINTS.integrations) };
  for (const largestRows of choices.largestRows) for (const vba of choices.vba) for (const remote of choices.remote) for (const integrations of choices.integrations) for (const users of [2, 15, 60]) {
    const r = assess(at({ largestRows, vba, remote, integrations, users, forms: 25 }));
    assert.equal(r.errors.length, 0);
    assert.ok(r.approach.why.length > 0, JSON.stringify({ largestRows, vba, remote, integrations, users }));
    assert.ok(r.risks.length > 0);
    assert.equal(r.checklist.length, 3);
    for (const g of r.checklist) assert.ok(g.items.length > 0);
    for (const x of r.reasons) assert.equal(typeof x.text, 'string');
  }
});
