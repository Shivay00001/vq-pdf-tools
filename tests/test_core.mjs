// VQ PDF Tools — core functional tests (Node). Uses the SAME pdf-lib /
// pdf.js calls the browser pages use, on REAL generated PDFs.
import { PDFDocument, StandardFonts, rgb, degrees, PageSizes } from 'pdf-lib';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import fs from 'node:fs';

let pass = 0, fail = 0;
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log('PASS', name, extra); }
  else { fail++; console.log('FAIL', name, extra); }
}
async function makePdf(pages, label) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) {
    const p = doc.addPage(PageSizes.A4);
    p.drawText(label + ' — page ' + i + ' of ' + pages, { x: 50, y: 700, size: 20, font });
  }
  return await doc.save();
}
// 1x1 red PNG (tiny valid image for images->PDF test)
const RED_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

const a = await makePdf(2, 'Doc A');
const b = await makePdf(3, 'Doc B');
fs.writeFileSync('/tmp/t-a.pdf', a); fs.writeFileSync('/tmp/t-b.pdf', b);

// MERGE: 2 + 3 pages -> 5
{
  const out = await PDFDocument.create();
  for (const bytes of [a, b]) {
    const src = await PDFDocument.load(bytes);
    const pages = await out.copyPages(src, src.getPageIndices());
    pages.forEach(p => out.addPage(p));
  }
  const saved = await out.save();
  ok('merge 2+3 pages', out.getPageCount() === 5, `pages=${out.getPageCount()} bytes=${saved.length}`);
  fs.writeFileSync('/tmp/t-merged.pdf', saved);
}
// SPLIT: range 1-3 of merged -> 3 pages
{
  const src = await PDFDocument.load(fs.readFileSync('/tmp/t-merged.pdf'));
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, [0, 1, 2]);
  pages.forEach(p => out.addPage(p));
  const saved = await out.save();
  ok('split 1-3 of 5', out.getPageCount() === 3, `pages=${out.getPageCount()}`);
}
// COMPRESS: re-save with object streams -> not larger
{
  const src = await PDFDocument.load(a);
  const saved = await src.save({ useObjectStreams: true });
  ok('compress re-save <= original', saved.length <= a.length, `${a.length} -> ${saved.length} bytes`);
}
// ROTATE: page 1 by 90
{
  const src = await PDFDocument.load(a);
  const p = src.getPage(0);
  p.setRotation(degrees((p.getRotation().angle + 90) % 360));
  const saved = await src.save();
  const re = await PDFDocument.load(saved);
  ok('rotate 90', re.getPage(0).getRotation().angle === 90, `angle=${re.getPage(0).getRotation().angle}`);
}
// DELETE: remove page 2 of 3 -> 2 pages
{
  const src = await PDFDocument.load(b);
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, [0, 2]);
  pages.forEach(p => out.addPage(p));
  ok('delete middle page', out.getPageCount() === 2, `pages=${out.getPageCount()}`);
}
// WATERMARK + PAGE NUMBERS: stamp 2-page doc
{
  const src = await PDFDocument.load(a);
  const font = await src.embedFont(StandardFonts.HelveticaBold);
  src.getPages().forEach((p, i) => {
    const { width, height } = p.getSize();
    p.drawText('CONFIDENTIAL', { x: 100, y: height / 2, rotate: degrees(45), size: 48, font, color: rgb(0.6, 0.6, 0.6), opacity: 0.25 });
    p.drawText('Page ' + (i + 1) + ' of 2', { x: 250, y: 20, size: 10, font, color: rgb(0.35, 0.35, 0.35) });
  });
  const saved = await src.save();
  ok('watermark+numbers', saved.length > a.length, `${a.length} -> ${saved.length} bytes`);
}
// IMAGES -> PDF: 2 PNGs -> 2 pages
{
  const out = await PDFDocument.create();
  for (let i = 0; i < 2; i++) {
    const img = await out.embedPng(RED_PNG);
    const page = out.addPage(PageSizes.A4);
    page.drawImage(img, { x: 100, y: 400, width: 200, height: 200 });
  }
  const saved = await out.save();
  ok('images->pdf 2 images', out.getPageCount() === 2, `pages=${out.getPageCount()} bytes=${saved.length}`);
  fs.writeFileSync('/tmp/t-img.pdf', saved);
}
// EXTRACT TEXT (pdf.js): merged PDF contains 'Doc A' text
{
  const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync('/tmp/t-merged.pdf')) }).promise;
  let text = '';
  for (let i = 1; i <= doc.numPages; i++) {
    const tc = await (await doc.getPage(i)).getTextContent();
    text += tc.items.map(it => it.str).join(' ') + '\n';
  }
  ok('extract text', text.includes('Doc A') && text.includes('Doc B'), `chars=${text.length}`);
}
// PDF -> IMAGES (pdf.js render): 2-page PDF renders 2 canvases (Node: use pdf.js + node-canvas? not available — verify render API exists + page count)
{
  const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync('/tmp/t-merged.pdf')) }).promise;
  const page = await doc.getPage(1);
  const vp = page.getViewport({ scale: 2 });
  ok('pdf->images render viewport', vp.width > 0 && vp.height > 0 && doc.numPages === 5, `pages=${doc.numPages} ${Math.round(vp.width)}x${Math.round(vp.height)}`);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
