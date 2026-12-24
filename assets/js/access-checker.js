// Access migration checker: scoring rules.
//
// This module is the whole logic of /tools/access-migration-checker/. It has no
// browser dependencies, so the same file runs in the page and in the unit tests
// (scripts/access-checker.test.mjs). Nothing here sends data anywhere.
//
// assess(answers) takes the form answers and returns:
//   level      'low' | 'moderate' | 'high' | 'very-high', with a label and the score
//   reasons    the answers that raised the score, largest first
//   risks      the main risks these answers point to
//   approach   a suggested route ('stay', 'data-only', 'power-apps' or 'custom'), with reasons
//   checklist  a tailored list of steps, grouped for printing
//
// The score is a rough guide, not a quote. It adds points per answer using the
// POINTS table below; LEVELS turns the total into a level. "Not sure" answers add
// a point or two, because unknowns are themselves a risk, and add a step to find out.

export const POINTS = {
  // Counts use bands: [upper bound, points]. The last band has no upper bound.
  tables: [[10, 0], [30, 1], [80, 2], [Infinity, 3]],
  users: [[5, 0], [20, 1], [50, 2], [Infinity, 3]],
  forms: [[10, 0], [30, 1], [80, 2], [Infinity, 3]],
  reports: [[10, 0], [30, 1], [Infinity, 2]],
  largestRows: { 'under-10k': 0, '10k-100k': 1, '100k-1m': 2, 'over-1m': 3, unknown: 1 },
  vba: { none: 0, some: 2, heavy: 4, unknown: 2 },
  linkedTables: { none: 0, few: 1, many: 2, unknown: 1 },
  integrations: { none: 0, files: 1, live: 3, unknown: 1 },
  dataQuality: { clean: 0, some: 1, messy: 3, unknown: 2 },
  remote: { none: 0, staff: 1, outside: 2 },
};

// Inclusive upper bound of each level's score.
export const LEVELS = [
  { id: 'low', label: 'Low', max: 5 },
  { id: 'moderate', label: 'Moderate', max: 11 },
  { id: 'high', label: 'High', max: 18 },
  { id: 'very-high', label: 'Very high', max: Infinity },
];

const COUNT_FIELDS = ['tables', 'users', 'forms', 'reports'];
const CHOICE_FIELDS = ['largestRows', 'vba', 'linkedTables', 'integrations', 'dataQuality', 'remote'];

// Checks the answers and returns a list of { field, message }. Empty when valid.
export function validate(answers) {
  const errors = [];
  for (const field of COUNT_FIELDS) {
    const value = answers[field];
    const min = field === 'tables' || field === 'users' ? 1 : 0;
    if (!Number.isInteger(value) || value < min || value > 100000) {
      errors.push({ field, message: `Enter a whole number${min ? ' of at least 1' : ''}.` });
    }
  }
  for (const field of CHOICE_FIELDS) {
    if (!(answers[field] in POINTS[field])) errors.push({ field, message: 'Choose an answer.' });
  }
  return errors;
}

function bandPoints(bands, value) {
  return bands.find(([max]) => value <= max)[1];
}

const REASON_TEXT = {
  tables: (a) => `${a.tables} tables to move and map`,
  users: (a) => `${a.users} people using it at the same time`,
  forms: (a) => `${a.forms} forms whose rules and screens need rebuilding or keeping`,
  reports: (a) => `${a.reports} reports to rebuild and check against the old totals`,
  largestRows: (a) => ({
    '10k-100k': 'a largest table of 10,000 to 100,000 rows',
    '100k-1m': 'a largest table of 100,000 to 1 million rows',
    'over-1m': 'a largest table of over 1 million rows',
    unknown: 'the size of the largest table is not known yet',
  })[a.largestRows],
  vba: (a) => ({
    some: 'some macros or VBA to read and carry over',
    heavy: 'business logic written in VBA, which has to be understood before it can be rebuilt',
    unknown: 'nobody is sure how much VBA or macro code there is',
  })[a.vba],
  linkedTables: (a) => ({
    few: 'a few linked tables, so some data lives outside the file',
    many: 'many linked tables, so a lot of the data lives outside the file',
    unknown: 'it is not known whether the file links to other data',
  })[a.linkedTables],
  integrations: (a) => ({
    files: 'regular imports or exports with Excel, CSV or email',
    live: 'live connections to other systems that depend on this data',
    unknown: 'it is not known which other systems use this data',
  })[a.integrations],
  dataQuality: (a) => ({
    some: 'some duplicates or blanks to clean',
    messy: 'messy data: duplicates, mixed formats and free text',
    unknown: 'the data quality has not been checked yet',
  })[a.dataQuality],
  remote: (a) => ({
    staff: 'staff need to use it away from the office',
    outside: 'people outside the business, such as clients or partners, need access',
  })[a.remote],
};

// Points for each answer, as [field, points] pairs.
export function score(answers) {
  return [
    ...COUNT_FIELDS.map((f) => [f, bandPoints(POINTS[f], answers[f])]),
    ...CHOICE_FIELDS.map((f) => [f, POINTS[f][answers[f]]]),
  ];
}

export function levelFor(total) {
  return LEVELS.find((l) => total <= l.max);
}

const APPROACHES = {
  stay: {
    title: 'Staying on Access may be the right call',
    summary: 'Nothing here forces a move. Split the tables from the forms, set up backups you have tested, and tidy the data. If one thing still hurts, moving only the data to SQL Server is the smallest step.',
  },
  'data-only': {
    title: 'Move the data to SQL Server and keep the Access screens',
    summary: 'The tables move to SQL Server or Azure SQL and Access links to them, so people keep the forms and reports they know. It fixes size, reliability and backups without rebuilding every screen.',
  },
  'power-apps': {
    title: 'Consider Power Apps with Dataverse',
    summary: 'If the business already uses Microsoft 365, Access can export tables to Dataverse and new screens can be built in Power Apps. It needs a Power Apps plan, and the logic in forms and VBA still has to be rebuilt.',
  },
  custom: {
    title: 'Plan for a custom web app',
    summary: 'The database, the people who need it or the systems around it have outgrown what Access can offer. A web app with its own database gives browser access, real permissions and proper integrations. It is also the most work.',
  },
};

// Picks one suggested approach. The rules run in order and the first match wins.
export function suggestApproach(a, level) {
  const smallData = a.largestRows === 'under-10k' || a.largestRows === '10k-100k';
  const liveIntegrations = a.integrations === 'live';
  const why = [];

  if (a.remote === 'none' && a.users <= 10 && smallData && !liveIntegrations && (level.id === 'low' || level.id === 'moderate')) {
    why.push('Everyone works in one place, and the user count and data size are well within what Access handles.');
    if (a.dataQuality !== 'clean') why.push('Cleaning the data is worth doing whether or not you move later.');
    return { id: 'stay', ...APPROACHES.stay, why };
  }

  const bigFrontEnd = a.forms + a.reports > 20 || a.vba === 'heavy';
  const dataPressure = a.users > 10 || !smallData;
  if (a.remote !== 'outside' && !liveIntegrations && (bigFrontEnd || (a.remote === 'none' && dataPressure))) {
    if (bigFrontEnd) why.push(`There is a lot built on top of the data (${a.forms} forms, ${a.reports} reports${a.vba === 'heavy' ? ', heavy VBA' : ''}), and this keeps it working.`);
    if (dataPressure) why.push('The number of users or the size of the data is the pressure, and a database server handles both better.');
    if (a.remote === 'staff') why.push('Remote staff would still need Access and a connection to the server, for example through remote desktop.');
    return { id: 'data-only', ...APPROACHES['data-only'], why };
  }

  if (a.remote === 'staff' && !liveIntegrations && a.vba !== 'heavy' && level.id !== 'very-high') {
    why.push('Staff need it away from the office, and there is no heavy VBA or live integration that would be hard to rebuild in a low-code tool.');
    return { id: 'power-apps', ...APPROACHES['power-apps'], why };
  }

  if (a.remote === 'outside') why.push('People outside the business need access, which calls for real logins and permissions in a browser.');
  if (liveIntegrations) why.push('Other systems depend on this data, and a web app with its own database can connect to them properly.');
  if (a.remote === 'staff' && a.vba === 'heavy') why.push('Staff need remote access and the logic in VBA has to be rebuilt anyway.');
  if (level.id === 'very-high') why.push('The overall complexity is very high, so the rebuild needs proper planning whichever tool you choose.');
  if (!why.length) why.push('The answers point past what keeping Access, or only moving its data, can solve.');
  return { id: 'custom', ...APPROACHES.custom, why };
}

export function risksFor(a) {
  const risks = [];
  if (a.vba === 'heavy' || a.vba === 'some') risks.push({ title: 'Logic hidden in VBA and macros', detail: 'Calculations, emails and exports that run in code are easy to miss and only show up when they stop happening.' });
  if (a.dataQuality === 'messy' || a.dataQuality === 'some') risks.push({ title: 'Duplicates and inconsistent data', detail: 'Merging records automatically can attach data to the wrong person. Matches the rules cannot settle need a human decision.' });
  if (a.tables > 10) risks.push({ title: 'Broken relationships between tables', detail: 'When the new system generates new IDs, every reference has to be remapped, or records end up linked to the wrong parent or to nothing.' });
  if (a.linkedTables === 'few' || a.linkedTables === 'many') risks.push({ title: 'Data outside the file', detail: 'Linked tables point at other files, workbooks or servers. Each is another source to migrate or connect.' });
  if (a.integrations === 'live') risks.push({ title: 'Other systems depending on the data', detail: 'Anything that reads or writes this database will break at cutover unless it moves too.' });
  if (a.largestRows === '100k-1m' || a.largestRows === 'over-1m') risks.push({ title: 'Large tables', detail: 'Big tables make each trial run slower and make row-by-row checks impractical, so validation has to rely on counts, totals and samples.' });
  if (a.remote === 'outside') risks.push({ title: 'Permissions for outside users', detail: 'Clients or partners must only see their own records. That has to be designed and tested, not added at the end.' });
  if (a.users > 20) risks.push({ title: 'Many people affected at cutover', detail: 'A failed switch stops a lot of work at once, so the rollback plan matters.' });
  if (a.reports > 10) risks.push({ title: 'Reports that no longer match', detail: 'A rebuilt report that totals differently from the old one destroys trust in the new system quickly.' });
  const unknowns = CHOICE_FIELDS.filter((f) => a[f] === 'unknown').length;
  if (unknowns) risks.push({ title: 'Unknowns', detail: `${unknowns} answer${unknowns > 1 ? 's were' : ' was'} "not sure". Each unknown is a place where the plan can change once someone looks.` });
  if (!risks.length) risks.push({ title: 'Few obvious risks', detail: 'The main risk left is assuming the data is cleaner than it is. Look at a real copy before deciding anything.' });
  return risks;
}

export function checklistFor(a, approachId) {
  const before = [
    'Copy the Access file while nobody has it open, and keep that copy untouched.',
    'List every table with its row count, and every relationship between tables.',
    'Look at a real copy of the data with the person who knows it best.',
  ];
  if (a.largestRows === 'unknown') before.push('Find the largest tables and count their rows.');
  if (a.vba !== 'none') before.push('Open every VBA module and macro, including any named AutoExec, and write down what each one does.');
  if (a.linkedTables !== 'none') before.push('Open the Linked Table Manager and list where each linked table points.');
  if (a.integrations !== 'none') before.push('List every import, export and system that reads or writes this data, and who owns each.');
  if (a.reports > 0) before.push('Ask which reports are actually used, and keep one recent copy of each as a reference.');
  if (a.dataQuality !== 'clean') before.push('Sample the data for duplicates, blank fields, phone formats and day/month date order.');

  const migration = [];
  if (approachId === 'stay') {
    migration.push('Split the database into a back-end file with the tables and a front-end file with the forms, if it is not split already.');
    migration.push('Schedule automatic backups and test that one restores.');
    migration.push('Write down what the database does and who knows it, so it does not depend on one person.');
  } else {
    migration.push('Decide how each old record will be linked to its new ID, and keep a mapping table.');
    migration.push('Write the migration as a script that runs from start to finish on a fresh copy.');
    if (a.dataQuality !== 'clean') migration.push('Clean what rules can fix safely and send everything else to a review list.');
    migration.push('Do a trial run on a copy, then compare row counts, totals and orphaned records with Access.');
    migration.push('Book time with the person who knows the data to review the records the rules could not settle.');
    if (approachId === 'data-only') migration.push('Relink the Access front end to the new tables and test every form, report and query that people use.');
    if (approachId === 'power-apps') migration.push('Check that the Power Apps plan and Dataverse environment are in place, and convert any multivalued fields before exporting.');
    if (a.remote === 'outside') migration.push('Design roles so outside users see only their own records, and test it with real accounts.');
    if (a.integrations === 'live') migration.push('Plan how each connected system switches to the new database at cutover.');
  }

  const cutover = approachId === 'stay'
    ? ['Review the decision once a year, or when users, data size or remote needs change.']
    : [
        'Pick a cutover date, freeze edits in Access and take a final copy.',
        'Decide in advance what would make you roll back and how long that option stays open.',
        'Keep Access available read-only for a few weeks, and never let people enter data in both.',
        'Archive the old file and remove it from shared drives once the new system is trusted.',
      ];
  return [
    { title: 'Before deciding anything', items: before },
    { title: approachId === 'stay' ? 'Making Access safer' : 'The migration', items: migration },
    { title: approachId === 'stay' ? 'Later' : 'Cutover and after', items: cutover },
  ];
}

export function assess(answers) {
  const errors = validate(answers);
  if (errors.length) return { errors };
  const points = score(answers);
  const total = points.reduce((sum, [, p]) => sum + p, 0);
  const level = levelFor(total);
  const reasons = points
    .filter(([, p]) => p > 0)
    .sort((x, y) => y[1] - x[1])
    .map(([field, p]) => ({ field, points: p, text: REASON_TEXT[field](answers) }));
  const approach = suggestApproach(answers, level);
  return {
    errors: [],
    total,
    level: { id: level.id, label: level.label },
    reasons,
    risks: risksFor(answers),
    approach,
    checklist: checklistFor(answers, approach.id),
  };
}
