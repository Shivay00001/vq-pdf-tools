# VQ PDF Tools — free online PDF tools (100% client-side)

One hub, 18 tools: Merge, Split, Compress, Images → PDF, PDF → Images,
Rotate, Delete Pages, Extract Text, Watermark & Page Numbers, Edit PDF
(add text), Sign PDF, Reorder Pages, Redact PDF, Repair PDF, PDF → Word,
PDF → Excel, Office → PDF (.docx/.xlsx/.pptx/.txt/.md/.csv), PDF → PDF/A
(best-effort archival copy). Plus Page Numbers and Scan to PDF shortcuts.

Live: https://apps.visionquantech.com/pdf-tools/

## How it works
- **100% client-side.** All processing runs in the browser with locally
  bundled libraries — `vendor/pdf-lib.min.js` (pdf-lib 1.17.1) and
  `vendor/pdfjs/` (pdfjs-dist 4.10.38). No uploads to any server, no keys,
  no backend, $0 running cost.
- **Privacy:** "files never leave your device" on every tool page.
- **Ads:** Google AdSense (ca-pub-2902639928261996, same account as the
  VisionQuantech blog) — one responsive slot per page. Ads are allowed on
  free tools per the site's ads rule.

## Files
- `index.html` — hub + SEO copy + FAQ
- `merge-pdf.html`, `split-pdf.html`, `compress-pdf.html`,
  `images-to-pdf.html`, `pdf-to-images.html`, `rotate-pdf.html`,
  `delete-pages.html`, `extract-text.html`, `watermark-pdf.html`
- `assets/style.css`, `assets/common.js` — shared styles/helpers
- `vendor/` — pdf-lib + pdf.js (bundled locally, no CDN)

## Honest limits
- Compress re-saves the PDF (removes unused objects, object streams).
  Typical saving 5–30%; image-heavy PDFs shrink little — images are NOT
  re-encoded.
- Extract Text reads embedded text only — scanned image-only PDFs return
  (almost) nothing; no OCR.
- Password-protected PDFs are rejected.
- Redact is VISUAL (black boxes over text) — the text layer underneath is
  not cryptographically removed.
- Sign is a drawn signature image — not a certified digital signature.
- PDF → Word/Excel and Office → PDF are TEXT-based: words and structure
  survive, exact formatting/fonts/tables/images do not.
- PDF → PDF/A is best-effort (metadata + clean rebuild), NOT certified PDF/A.
- No Word/Excel export, no OCR, no e-sign — out of scope for v1.

## NOT feasible client-side (listed honestly, not silently dropped)
- **Protect with password / Unlock password-protected PDFs** — pdf-lib
  has no encryption support. Needs a server (qpdf/pdfcpu) or a WASM
  build of a PDF engine.
- **True native .pptx export from PDF** — no client-side library writes
  real .pptx from PDF content. Closest: PDF → Images (each page a PNG
  for slides).
- **OCR** (text from scanned images) — needs a server or a ~10MB+ WASM
  model (Tesseract.js); not shipped in v1.
- **Certified PDF/A** — needs font embedding + OutputIntent colour
  profile + validation; browser cannot do it.
- Suggested file size: up to ~50 MB each (browser memory).

## Tests
`tests/test_core.mjs` + `tests/test_extended.mjs` (Node, pdf-lib +
pdfjs-dist + mammoth + xlsx + jszip): 21 tests, all passing — every
tool's core operation on real generated files. Run from the build dir
(where node_modules lives):
`node test_core.mjs && node test_extended.mjs`
