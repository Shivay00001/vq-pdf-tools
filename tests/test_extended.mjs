// VQ PDF Tools — extended tests for v2 tools (Node). Same calls the pages use.
import { PDFDocument, StandardFonts, rgb, degrees, PageSizes } from 'pdf-lib';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import mammoth from 'mammoth';
import * as XLSX from 'xlsx';
import JSZip from 'jszip';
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
async function pdfText(bytes) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes) }).promise;
  let t = '';
  for (let i = 1; i <= doc.numPages; i++) {
    t += (await (await doc.getPage(i)).getTextContent()).items.map(it => it.str).join(' ') + '\n';
  }
  return t;
}
const a = await makePdf(3, 'Doc A');

// EDIT TEXT: stamp text on page 2, verify via extraction
{
  const doc = await PDFDocument.load(a);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  doc.getPage(1).drawText('APPROVED by Nerc', { x: 50, y: 40, size: 14, font, color: rgb(0, 0, 0) });
  const saved = await doc.save();
  const text = await pdfText(saved);
  ok('edit-text stamped', text.includes('APPROVED by Nerc'), `chars=${text.length}`);
}
// SIGN: embed a PNG signature image on page 1
{
  const RED_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const doc = await PDFDocument.load(a);
  const img = await doc.embedPng(RED_PNG);
  doc.getPage(0).drawImage(img, { x: 50, y: 60, width: 180, height: 60 });
  const saved = await doc.save();
  ok('sign image embedded', saved.length > a.length && (await PDFDocument.load(saved)).getPageCount() === 3, `${a.length} -> ${saved.length} bytes`);
}
// REORDER: reverse 3 pages, verify first page text is now page 3
{
  const src = await PDFDocument.load(a);
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, [2, 1, 0]);
  pages.forEach(p => out.addPage(p));
  const text = await pdfText(await out.save());
  ok('reorder reversed', text.indexOf('page 3') < text.indexOf('page 1'), 'page 3 now first');
}
// REDACT: find 'Doc A' positions, draw black rects, output valid
{
  const data = new Uint8Array(a);
  const jdoc = await pdfjs.getDocument({ data }).promise;
  const doc = await PDFDocument.load(a);
  let hits = 0;
  for (let i = 1; i <= jdoc.numPages; i++) {
    const tc = await (await jdoc.getPage(i)).getTextContent();
    const p = doc.getPage(i - 1);
    for (const it of tc.items) {
      if ((it.str || '').toLowerCase().includes('doc a')) {
        p.drawRectangle({ x: it.transform[4] - 1, y: it.transform[5] - 3, width: (it.width || 50) + 2, height: (it.height || 12) + 4, color: rgb(0, 0, 0) });
        hits++;
      }
    }
  }
  const saved = await doc.save();
  ok('redact black boxes', hits === 3 && saved.length > a.length, `hits=${hits}`);
}
// REPAIR: rebuild from scratch
{
  const src = await PDFDocument.load(a);
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, src.getPageIndices());
  pages.forEach(p => out.addPage(p));
  const saved = await out.save({ useObjectStreams: true });
  ok('repair rebuild', (await PDFDocument.load(saved)).getPageCount() === 3, 'pages=3');
}
// PDF->WORD: text -> .doc HTML contains content
{
  const text = await pdfText(a);
  const docHtml = '<html><body>' + text.split('\n').map(l => '<p>' + l + '</p>').join('') + '</body></html>';
  ok('pdf->word doc html', docHtml.includes('Doc A') && docHtml.includes('page 2'), `chars=${docHtml.length}`);
}
// PDF->EXCEL: lines -> CSV
{
  const text = await pdfText(a);
  const csv = text.split('\n').filter(Boolean).map(l => '"' + l.replace(/"/g, '""') + '"').join('\n');
  ok('pdf->excel csv', csv.includes('Doc A') && csv.split('\n').length === 3, `rows=${csv.split('\n').length}`);
}
// OFFICE->PDF: build a minimal .docx via jszip, convert with mammoth
{
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file('_rels/.rels', '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/document.xml', '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Hello DOCX World</w:t></w:r></w:p></w:body></w:document>');
  const docxBuf = await zip.generateAsync({ type: 'nodebuffer' });
  const r = await mammoth.extractRawText({ buffer: docxBuf });
  ok('docx via mammoth', r.value.includes('Hello DOCX World'), JSON.stringify(r.value.trim()));
}
// OFFICE->PDF: xlsx round-trip via SheetJS
{
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Name', 'Amount'], ['Shivam', 100]]), 'Sheet1');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  const wb2 = XLSX.read(buf, { type: 'buffer' });
  const csv = XLSX.utils.sheet_to_csv(wb2.Sheets.Sheet1);
  ok('xlsx via SheetJS', csv.includes('Shivam') && csv.includes('100'), JSON.stringify(csv.trim()));
}
// OFFICE->PDF: minimal .pptx text extraction via jszip
{
  const zip = new JSZip();
  zip.file('ppt/slides/slide1.xml', '<?xml version="1.0"?><p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:sp><p:txBody><a:p><a:r><a:t>Hello PPTX Slide</a:t></a:r></a:p></p:txBody></p:sp></p:sld>');
  const buf = await zip.generateAsync({ type: 'nodebuffer' });
  const z2 = await JSZip.loadAsync(buf);
  const xml = await z2.file('ppt/slides/slide1.xml').async('string');
  const texts = [...xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map(m => m[1]);
  ok('pptx text via jszip', texts.join(' ').includes('Hello PPTX Slide'), JSON.stringify(texts));
}
// PDF/A: metadata embedded
{
  const src = await PDFDocument.load(a);
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, src.getPageIndices());
  pages.forEach(p => out.addPage(p));
  out.setTitle('Test Archival'); out.setAuthor('VQ PDF Tools');
  const saved = await out.save();
  const re = await PDFDocument.load(saved);
  ok('pdf/a metadata', re.getTitle() === 'Test Archival' && re.getAuthor() === 'VQ PDF Tools', `title=${re.getTitle()}`);
}
// TEXT->PDF wrap (office-to-pdf buildPdf core): plain text -> 1+ page PDF
{
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const p = doc.addPage(PageSizes.A4);
  p.drawText('Plain text to PDF works.', { x: 56, y: 750, size: 11, font });
  const saved = await doc.save();
  ok('text->pdf', (await PDFDocument.load(saved)).getPageCount() === 1, `bytes=${saved.length}`);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
