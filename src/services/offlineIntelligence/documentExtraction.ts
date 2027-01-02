import * as RNFS from '@dr.pogodin/react-native-fs';
import {Buffer} from 'buffer';
import {unzipSync, strFromU8} from 'fflate';

const decodeXml = (value: string) =>
  value
    .replace(/<w:tab\b[^>]*\/>/g, '\t')
    .replace(/<w:br\b[^>]*\/>/g, '\n')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n) =>
      String.fromCodePoint(parseInt(n, 16)),
    )
    // Last, so an escaped entity such as &amp;lt; is not decoded twice.
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

async function extractDocx(uri: string): Promise<string> {
  const base64 = await RNFS.readFile(uri, 'base64');
  const archive = unzipSync(new Uint8Array(Buffer.from(base64, 'base64')));
  const document = archive['word/document.xml'];
  if (!document) throw new Error('DOCX does not contain word/document.xml');
  const text = decodeXml(strFromU8(document));
  if (!text) throw new Error('No readable text was found in this DOCX file.');
  return text;
}

async function extractPdf(uri: string): Promise<string> {
  // Loaded only for a PDF, so a problem in this library cannot stop the app.
  const {getDocument} = require('pdfjs-dist/legacy/build/pdf.js');
  // No web worker here: hand pdf.js its worker code to run on this thread.
  (
    globalThis as any
  ).pdfjsWorker = require('pdfjs-dist/legacy/build/pdf.worker.js');
  const base64 = await RNFS.readFile(uri, 'base64');
  const data = new Uint8Array(Buffer.from(base64, 'base64'));
  const task = getDocument({
    data,
    useSystemFonts: false,
    isEvalSupported: false,
    disableFontFace: true,
  });
  const pdf = await task.promise;
  const pages: string[] = [];
  try {
    for (let pageNo = 1; pageNo <= pdf.numPages; pageNo++) {
      const page = await pdf.getPage(pageNo);
      const content = await page.getTextContent();
      const line = content.items
        .map((item: {str?: string}) => ('str' in item ? item.str : ''))
        .join(' ');
      if (line.trim()) pages.push(line);
    }
  } finally {
    await pdf.destroy();
  }
  const text = pages.join('\n\n').trim();
  if (!text)
    throw new Error(
      'No selectable text found. This may be a scanned PDF; OCR is not included.',
    );
  return text;
}

export async function extractDocumentText(
  uri: string,
  name: string,
): Promise<string> {
  const ext = name.toLowerCase().split('.').pop();
  if (ext === 'pdf') return extractPdf(uri);
  if (ext === 'docx') return extractDocx(uri);
  if (['txt', 'md', 'markdown', 'json', 'csv'].includes(ext || '')) {
    return RNFS.readFile(uri, 'utf8');
  }
  throw new Error('Supported formats: PDF, DOCX, TXT, Markdown, JSON and CSV.');
}
