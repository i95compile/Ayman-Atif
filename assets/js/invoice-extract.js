/* InvoiceFlow's text rules, ported from src/processor/extractor.py (github.com/i95compile/PDF2Excel-Invoices, MIT).
   Pure functions with no DOM or network access, so the same code runs in the page and in the tests. */

/** Group pdf.js text items ({str, x, y}) into lines, top to bottom and left to right, like pdfplumber's extract_text. */
export function linesFromItems(items, tolerance = 3) {
  const rows = [];
  for (const item of items) {
    if (!item.str || !item.str.trim()) continue;
    let row = rows.find((r) => Math.abs(r.y - item.y) < tolerance);
    if (!row) rows.push((row = { y: item.y, items: [] }));
    row.items.push(item);
  }
  rows.sort((a, b) => b.y - a.y);
  return rows.map((r) => r.items.sort((a, b) => a.x - b.x).map((i) => i.str.trim()).join(' '));
}

/** Parse a currency-like string into a number, as parse_money does. */
export function parseMoney(value) {
  if (!value) return null;
  const cleaned = String(value).replace(/,/g, '').replace(/[^\d.\-]/g, '');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

const firstMatch = (re, text) => {
  const m = text.match(re);
  return m ? (m[1] ?? m[0]).trim() : null;
};

const round2 = (n) => Math.round(n * 100) / 100;

/** Turn the text of one PDF into InvoiceFlow's fields. Missing fields are null, never guessed. */
export function extractInvoice(text) {
  const lineItems = [];
  const itemLine = /^(.+?)\s+(\d+)\s+\$?([0-9,]+\.[0-9]{2})\s+\$?([0-9,]+\.[0-9]{2})\s*$/gm;
  for (const m of text.matchAll(itemLine)) {
    const description = m[1].trim();
    if (['description', 'subtotal'].includes(description.toLowerCase())) continue;
    lineItems.push({ description, quantity: Number(m[2]), unit_price: parseMoney(m[3]), total: parseMoney(m[4]) });
  }
  const subtotalText = firstMatch(/Subtotal\s+\$?\s*([0-9,]+\.[0-9]{2})/i, text);
  let subtotal = subtotalText ? parseMoney(subtotalText) : null;
  // As in the Python version, a missing subtotal is the sum of the line totals.
  let subtotalFromItems = false;
  if (subtotal === null && lineItems.some((i) => i.total !== null)) {
    subtotal = round2(lineItems.reduce((s, i) => s + (i.total ?? 0), 0));
    subtotalFromItems = true;
  }
  return {
    invoice_number: firstMatch(/Invoice\s*#\s*:\s*([A-Z0-9\-]+)/i, text),
    date: firstMatch(/Date\s*:\s*([0-9]{4}-[0-9]{2}-[0-9]{2})/i, text),
    from: firstMatch(/From\s*\n([^\n]+)/i, text),
    bill_to: firstMatch(/Bill To\s*\n([^\n]+)/i, text),
    subtotal,
    subtotal_from_items: subtotalFromItems,
    line_items: lineItems,
  };
}

/** Compare the line totals with the subtotal. Returns null when there is nothing to compare. */
export function totalsCheck(invoice) {
  const totals = invoice.line_items.map((i) => i.total).filter((t) => typeof t === 'number');
  if (!totals.length || typeof invoice.subtotal !== 'number' || invoice.subtotal_from_items) return null;
  const sum = round2(totals.reduce((s, t) => s + t, 0));
  return { sum, subtotal: invoice.subtotal, matches: Math.abs(sum - invoice.subtotal) < 0.005 };
}

/** True when a PDF has (almost) no text layer, which usually means a scan or a photo. */
export function looksScanned(text, pageCount) {
  return text.replace(/\s+/g, '').length < 20 * Math.max(1, pageCount);
}
