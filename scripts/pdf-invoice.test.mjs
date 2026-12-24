// Run from the repository root: node --test "scripts/*.test.mjs"
// The fixture PDFs come from InvoiceFlow's generator. expected.json is what the Python extractor returns for them,
// and pdfjs-items.json is the text pdf.js reads from them, so these tests check the JavaScript port against Python.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { linesFromItems, extractInvoice, totalsCheck, looksScanned, parseMoney } from '../assets/js/invoice-extract.js';
import { buildXlsx, invoicesToSheets, crc32 } from '../assets/js/xlsx-writer.js';

const dir = new URL('./fixtures/invoiceflow/', import.meta.url);
const expected = JSON.parse(fs.readFileSync(new URL('expected.json', dir), 'utf8'));
const items = JSON.parse(fs.readFileSync(new URL('pdfjs-items.json', dir), 'utf8'));
const textOf = (pages) => pages.map((p) => linesFromItems(p).join('\n')).join('\n');

test('JavaScript extraction matches the Python extractor on every fixture invoice', () => {
  assert.equal(Object.keys(expected).length, 21);
  for (const [file, want] of Object.entries(expected)) {
    const got = extractInvoice(textOf(items[file]));
    for (const key of ['invoice_number', 'date', 'from', 'bill_to', 'subtotal']) assert.equal(got[key], want[key], `${file} ${key}`);
    assert.deepEqual(got.line_items, want.line_items, `${file} line items`);
  }
});

test('the sample invoice is read in full and its totals add up', () => {
  const inv = extractInvoice(textOf(items['sample-invoice.pdf']));
  assert.equal(inv.invoice_number, 'INV-2026-000417');
  assert.equal(inv.line_items.length, 4);
  assert.deepEqual(totalsCheck(inv), { sum: 1070.5, subtotal: 1070.5, matches: true });
});

test('fields that are not on the page stay empty instead of being guessed', () => {
  const inv = extractInvoice('Facture N° 12\nDate 14/11/2026\nTotal TTC 1 200,00');
  assert.equal(inv.invoice_number, null);
  assert.equal(inv.date, null);
  assert.equal(inv.subtotal, null);
  assert.deepEqual(inv.line_items, []);
  assert.equal(totalsCheck(inv), null);
});

test('a missing subtotal falls back to the sum of line totals, as in Python, and is flagged', () => {
  const inv = extractInvoice('Widget 2 $5.00 $10.00\nGadget 1 $2.50 $2.50');
  assert.equal(inv.subtotal, 12.5);
  assert.equal(inv.subtotal_from_items, true);
  assert.equal(totalsCheck(inv), null);
});

test('a subtotal that differs from the line totals is reported', () => {
  const inv = extractInvoice('Widget 2 $5.00 $10.00\nSubtotal $11.00');
  assert.deepEqual(totalsCheck(inv), { sum: 10, subtotal: 11, matches: false });
});

test('scans are detected by their missing text layer', () => {
  assert.equal(looksScanned('', 1), true);
  assert.equal(looksScanned('  \n ', 3), true);
  assert.equal(looksScanned(textOf(items['sample-invoice.pdf']), 1), false);
});

test('parseMoney follows the Python rules', () => {
  assert.equal(parseMoney('$2,308.32'), 2308.32);
  assert.equal(parseMoney(''), null);
  assert.equal(parseMoney('abc'), null);
});

test('crc32 matches the standard check value', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
});

test('the workbook opens in openpyxl with both sheets and the edited values', (t) => {
  const invoices = Object.entries(expected).slice(0, 3).map(([file, inv]) => ({ source_file: file, ...inv }));
  invoices[0].bill_to = 'Edited & <checked> by a person';
  const bytes = buildXlsx(invoicesToSheets(invoices));
  const out = path.join(os.tmpdir(), `invoiceflow-test-${process.pid}.xlsx`);
  fs.writeFileSync(out, bytes);
  t.after(() => fs.rmSync(out, { force: true }));
  let report;
  try {
    report = execFileSync(process.env.PYTHON || 'python3', ['-c', `
import sys, json, openpyxl
wb = openpyxl.load_workbook(sys.argv[1])
print(json.dumps({s: [[c.value for c in r] for r in wb[s].iter_rows()] for s in wb.sheetnames}))`, out], { stdio: ['ignore', 'pipe', 'pipe'] }).toString();
  } catch (e) {
    if (/No module named 'openpyxl'/.test(String(e.stderr))) return t.skip('openpyxl is not installed');
    throw e;
  }
  const book = JSON.parse(report);
  assert.deepEqual(Object.keys(book), ['Invoices', 'LineItems']);
  assert.deepEqual(book.Invoices[0], ['source_file', 'invoice_number', 'date', 'bill_to', 'from', 'subtotal', 'line_item_count']);
  assert.equal(book.Invoices[1][3], 'Edited & <checked> by a person');
  assert.equal(book.Invoices[1][5], invoices[0].subtotal);
  assert.equal(book.LineItems.length, 1 + invoices.reduce((s, i) => s + i.line_items.length, 0));
});
