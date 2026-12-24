/* PDF invoice to Excel: reads PDFs on this device with pdf.js, shows the fields for review, exports .xlsx.
   pdf.js (about 430 KB) loads only when the visitor picks a file or the sample. Files are never uploaded. */
import { linesFromItems, extractInvoice, totalsCheck, looksScanned, parseMoney } from './invoice-extract.js';
import { buildXlsx, invoicesToSheets } from './xlsx-writer.js';

const MAX_BYTES = 25 * 1024 * 1024;
const $ = (sel, root = document) => root.querySelector(sel);
const input = $('#invoice-files');
const sampleButton = $('#try-sample');
const status = $('#reader-status');
const results = $('#results');
const list = $('#invoice-list');
const exportButton = $('#export-xlsx');
const clearButton = $('#clear-all');
const errorSummary = $('#export-errors');
const resultsTitle = $('#results-title');

let pdfjs = null;
let nextId = 1;

async function loadReader() {
  if (pdfjs) return pdfjs;
  status.textContent = 'Loading the PDF reader…';
  pdfjs = await import('/assets/vendor/pdfjs/pdf.min.js');
  pdfjs.GlobalWorkerOptions.workerSrc = '/assets/vendor/pdfjs/pdf.worker.min.js';
  return pdfjs;
}

async function readPdf(name, bytes) {
  if (bytes.byteLength > MAX_BYTES) return { name, problem: 'This file is larger than 25 MB, so it was skipped.' };
  const task = pdfjs.getDocument({ data: bytes, isEvalSupported: false, verbosity: 0 });
  try {
    const doc = await task.promise;
    const pages = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const content = await (await doc.getPage(n)).getTextContent();
      pages.push(linesFromItems(content.items.filter((i) => 'str' in i).map((i) => ({ str: i.str, x: i.transform[4], y: i.transform[5] }))).join('\n'));
    }
    const pageCount = doc.numPages;
    const text = pages.join('\n');
    if (looksScanned(text, pageCount)) return { name, problem: 'This PDF has no text to read, so it is probably a scan or a photo. This tool cannot read scans.' };
    return { name, text, pageCount, invoice: extractInvoice(text) };
  } catch (e) {
    if (e && e.name === 'PasswordException') return { name, problem: 'This PDF is password-protected. Remove the password and try again.' };
    return { name, problem: 'This file could not be read as a PDF.' };
  } finally {
    // Frees the worker's copy of the file.
    task.destroy();
  }
}

const FIELDS = [
  ['invoice_number', 'Invoice number'],
  ['date', 'Date'],
  ['from', 'From'],
  ['bill_to', 'Bill to'],
  ['subtotal', 'Subtotal'],
];

const el = (tag, attrs = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v === null || v === undefined) continue;
    if (k === 'class') node.className = v; else if (k === 'text') node.textContent = v; else node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...children.filter(Boolean));
  return node;
};

const show = (v) => (v === null || v === undefined ? '' : String(v));
const money = (v) => (typeof v === 'number' ? v.toFixed(2) : show(v));

function itemRow(id, item = {}) {
  const row = el('tr', { class: 'inv-item' });
  const cell = (key, label, mode) => el('td', {}, el('input', { type: 'text', name: key, value: key === 'unit_price' || key === 'total' ? money(item[key]) : show(item[key]), 'aria-label': label, inputmode: mode, class: mode ? 'inv-num' : null }));
  row.append(
    cell('description', 'Description'),
    cell('quantity', 'Quantity', 'decimal'),
    cell('unit_price', 'Unit price', 'decimal'),
    cell('total', 'Line total', 'decimal'),
    el('td', {}, el('button', { type: 'button', class: 'inv-link', 'data-action': 'remove-line', text: 'Remove' })),
  );
  return row;
}

function card(result) {
  const id = 'inv-' + nextId++;
  const root = el('section', { class: 'inv-card', id, 'aria-labelledby': id + '-title', 'data-file': result.name });
  root.append(el('h3', { id: id + '-title', class: 'inv-file', text: result.name }));
  if (result.problem) {
    root.classList.add('is-problem');
    root.append(el('p', { class: 'inv-problem', text: result.problem }));
    root.append(el('div', { class: 'inv-card-actions' }, el('button', { type: 'button', class: 'inv-link', 'data-action': 'remove-invoice', text: 'Remove from the list' })));
    return root;
  }
  const inv = result.invoice;
  const found = FIELDS.filter(([k]) => inv[k] !== null).length;
  const check = totalsCheck(inv);
  const notes = [`${found} of ${FIELDS.length} fields and ${inv.line_items.length} line ${inv.line_items.length === 1 ? 'item' : 'items'} found.`];
  if (check) notes.push(check.matches ? 'The line totals add up to the subtotal.' : `The line totals add up to ${check.sum.toFixed(2)}, not the subtotal of ${check.subtotal.toFixed(2)}. Check them.`);
  if (inv.subtotal_from_items) notes.push('No subtotal was found, so it was worked out from the line totals.');
  if (found === 0 && !inv.line_items.length) notes.push('Nothing matched InvoiceFlow’s layout. You can type the values in, or remove this file.');
  root.append(el('p', { class: 'inv-summary' + (check && !check.matches ? ' is-warning' : '') , text: notes.join(' ') }));

  const grid = el('div', { class: 'inv-fields' });
  for (const [key, label] of FIELDS) {
    const fid = `${id}-${key}`;
    const missing = inv[key] === null;
    grid.append(el('div', { class: 'inv-field' + (missing ? ' is-missing' : '') },
      el('label', { for: fid, text: label }),
      el('input', { id: fid, name: key, type: 'text', value: key === 'subtotal' ? money(inv[key]) : show(inv[key]), inputmode: key === 'subtotal' ? 'decimal' : null, 'aria-describedby': missing ? fid + '-note' : null }),
      missing ? el('span', { class: 'inv-note', id: fid + '-note', text: 'Not found on the page' }) : null,
    ));
  }
  root.append(grid);

  const tbody = el('tbody');
  inv.line_items.forEach((item) => tbody.append(itemRow(id, item)));
  root.append(el('div', { class: 'inv-table-wrap' }, el('table', { class: 'inv-items' },
    el('caption', { text: 'Line items' }),
    el('thead', {}, el('tr', {}, ...['Description', 'Qty', 'Unit price', 'Total'].map((h) => el('th', { scope: 'col', text: h })), el('th', { scope: 'col' }, el('span', { class: 'tool-sr', text: 'Actions' })))),
    tbody)));
  const raw = el('details', { class: 'inv-raw' }, el('summary', { text: 'Show the text that was read' }), el('pre', { text: result.text, tabindex: '0', 'aria-label': 'Text read from ' + result.name }));
  root.append(el('div', { class: 'inv-card-actions' },
    el('button', { type: 'button', class: 'inv-link', 'data-action': 'add-line', text: 'Add a line' }),
    el('button', { type: 'button', class: 'inv-link', 'data-action': 'remove-invoice', text: 'Remove this invoice' })), raw);
  return root;
}

function refresh() {
  const cards = list.querySelectorAll('.inv-card');
  const readable = list.querySelectorAll('.inv-card:not(.is-problem)');
  results.hidden = cards.length === 0;
  exportButton.disabled = readable.length === 0;
}

async function handle(files) {
  errorSummary.hidden = true;
  if (!files.length) return;
  input.disabled = sampleButton.disabled = true;
  try {
    await loadReader();
    let read = 0, problems = 0;
    for (const [i, f] of files.entries()) {
      status.textContent = `Reading ${i + 1} of ${files.length}: ${f.name}`;
      const result = await readPdf(f.name, new Uint8Array(await f.bytes()));
      if (result.problem) problems++; else read++;
      list.append(card(result));
    }
    status.textContent = `Done. ${read} read${problems ? `, ${problems} could not be read` : ''}. Check the fields below, then download the workbook.`;
    refresh();
    resultsTitle.focus();
  } catch {
    status.textContent = 'The PDF reader could not load. Check your connection and try again.';
  } finally {
    input.disabled = sampleButton.disabled = false;
    input.value = '';
  }
}

input.addEventListener('change', () => handle([...input.files].map((f) => ({ name: f.name, bytes: () => f.arrayBuffer() }))));

sampleButton.addEventListener('click', () => handle([{
  name: 'sample-invoice.pdf',
  bytes: async () => {
    const res = await fetch('/assets/samples/sample-invoice.pdf');
    if (!res.ok) throw new Error('sample');
    return res.arrayBuffer();
  },
}]));

list.addEventListener('click', (e) => {
  const button = e.target.closest('button[data-action]');
  if (!button) return;
  const root = button.closest('.inv-card');
  const action = button.dataset.action;
  if (action === 'add-line') {
    const row = itemRow(root.id);
    root.querySelector('.inv-items tbody').append(row);
    row.querySelector('input').focus();
  } else if (action === 'remove-line') {
    const next = button.closest('tr').nextElementSibling || button.closest('tr').previousElementSibling;
    button.closest('tr').remove();
    (next ? next.querySelector('input') : root.querySelector('[data-action="add-line"]')).focus();
  } else if (action === 'remove-invoice') {
    const next = root.nextElementSibling || root.previousElementSibling;
    root.remove();
    refresh();
    (next ? next.querySelector('h3') : resultsTitle).focus();
  }
});

list.addEventListener('input', (e) => {
  const field = e.target.closest('.inv-field');
  if (field && e.target.value.trim()) field.classList.remove('is-missing');
});

// Collect what the visitor sees now, including their edits. Numbers must be numbers or left empty.
function collect() {
  const invoices = [], errors = [];
  const num = (input, label, where) => {
    const raw = input.value.trim();
    input.removeAttribute('aria-invalid');
    if (!raw) return null;
    const n = parseMoney(raw);
    if (n === null || !/^[\s$€£]*-?[\d,]*\.?\d+\s*$/.test(raw)) {
      input.setAttribute('aria-invalid', 'true');
      errors.push({ input, text: `${where}: ${label} must be a number, like 1250.00` });
    }
    return n;
  };
  for (const root of list.querySelectorAll('.inv-card:not(.is-problem)')) {
    const file = root.dataset.file;
    const get = (name) => root.querySelector(`.inv-fields [name="${name}"]`);
    const inv = { source_file: file };
    for (const [key, label] of FIELDS) inv[key] = key === 'subtotal' ? num(get(key), label, file) : get(key).value.trim() || null;
    inv.line_items = [...root.querySelectorAll('.inv-item')].map((row, i) => {
      const cell = (n) => row.querySelector(`[name="${n}"]`);
      const where = `${file}, line ${i + 1}`;
      return { description: cell('description').value.trim() || null, quantity: num(cell('quantity'), 'Qty', where), unit_price: num(cell('unit_price'), 'Unit price', where), total: num(cell('total'), 'Total', where) };
    }).filter((item) => Object.values(item).some((v) => v !== null));
    invoices.push(inv);
  }
  return { invoices, errors };
}

exportButton.addEventListener('click', () => {
  const { invoices, errors } = collect();
  errorSummary.replaceChildren();
  if (errors.length) {
    errorSummary.append(el('p', { text: `Fix ${errors.length === 1 ? 'this value' : `these ${errors.length} values`} before downloading:` }));
    const ul = el('ul');
    for (const err of errors) {
      const b = el('button', { type: 'button', text: err.text });
      b.addEventListener('click', () => err.input.focus());
      ul.append(el('li', {}, b));
    }
    errorSummary.append(ul);
    errorSummary.hidden = false;
    errorSummary.focus();
    return;
  }
  errorSummary.hidden = true;
  const blob = new Blob([buildXlsx(invoicesToSheets(invoices))], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: 'invoices.xlsx' });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  status.textContent = `Workbook created with ${invoices.length} ${invoices.length === 1 ? 'invoice' : 'invoices'}. Check your downloads for invoices.xlsx.`;
});

clearButton.addEventListener('click', () => {
  list.replaceChildren();
  errorSummary.hidden = true;
  status.textContent = 'Cleared. Nothing was kept.';
  refresh();
  input.focus();
});

$('#tool-ready').hidden = false;
