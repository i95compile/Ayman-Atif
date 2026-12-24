# InvoiceFlow fixture

Shared test set for the browser port of InvoiceFlow (`assets/js/invoice-extract.js`).

- `INV-2026-0000*.pdf`: made by InvoiceFlow's own generator (`python app.py generate`), so all data is synthetic.
- `sample-invoice.pdf`: the sample offered on the tool page (`assets/samples/`), made with InvoiceFlow's template and invented names.
- `expected.json`: what InvoiceFlow's Python `TextExtractor` returns for each PDF.
- `pdfjs-items.json`: the text items pdf.js 6.5.438 reads from each PDF (`str`, `x`, `y` per page).

`scripts/pdf-invoice.test.mjs` runs the JavaScript rules on `pdfjs-items.json` and must match `expected.json` exactly.
If the Python rules change, regenerate `expected.json` from the InvoiceFlow repository and run the tests.
