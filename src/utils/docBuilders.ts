// Markdown -> xlsx / docx / pptx / pdf. Pure JS, no native code.
import {zipSync, strToU8} from 'fflate';

export type DocFormat = 'pdf' | 'docx' | 'xlsx' | 'pptx';
type Block =
  | {kind: 'h'; level: number; text: string}
  | {kind: 'p'; text: string}
  | {kind: 'table'; rows: string[][]};

const clean = (s: string) =>
  s
    .replace(/\*\*|__|`/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .trim();

export function parseMarkdown(md: string): Block[] {
  const out: Block[] = [];
  let table: string[][] | null = null;
  for (const raw of md.split(/\r?\n/)) {
    const line = raw.trim();
    if (/^\|.*\|$/.test(line)) {
      if (!table) {
        table = [];
        out.push({kind: 'table', rows: table});
      }
      if (!/^[|\s:-]+$/.test(line)) {
        table.push(line.slice(1, -1).split('|').map(clean));
      }
      continue;
    }
    table = null;
    const h = /^(#{1,6})\s+(.*)/.exec(line);
    if (h) {
      out.push({kind: 'h', level: h[1].length, text: clean(h[2])});
    } else if (line && !/^(```|---+$)/.test(line)) {
      out.push({kind: 'p', text: clean(line.replace(/^[-*+]\s+/, '• '))});
    }
  }
  return out;
}

const esc = (s: string) =>
  s
    .replace(/[^\t\n\r\u0020-\uD7FF\uD800-\uDFFF\uE000-\uFFFD]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const REL =
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const CT = 'application/vnd.openxmlformats-officedocument.';
const rels = (list: [string, string][]) =>
  `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list
    .map(
      ([type, target], i) =>
        `<Relationship Id="rId${i + 1}" Type="${REL}/${type}" Target="${target}"/>`,
    )
    .join('')}</Relationships>`;

function pack(
  files: Record<string, string>,
  types: [string, string][],
  main: string,
) {
  files['[Content_Types].xml'] =
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    types
      .map(
        ([p, t]) => `<Override PartName="/${p}" ContentType="${CT}${t}+xml"/>`,
      )
      .join('') +
    '</Types>';
  files['_rels/.rels'] = rels([['officeDocument', main]]);
  const zip: Record<string, Uint8Array> = {};
  for (const name of Object.keys(files)) {
    zip[name] = strToU8(XML + files[name]);
  }
  return zipSync(zip, {level: 1});
}

function docx(blocks: Block[]) {
  const W =
    'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const para = (text: string, size = 22, bold = false) =>
    `<w:p><w:pPr><w:spacing w:after="120"/></w:pPr><w:r><w:rPr>${bold ? '<w:b/><w:bCs/>' : ''}<w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr><w:t xml:space="preserve">${esc(text)}</w:t></w:r></w:p>`;
  const border = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
    .map(s => `<w:${s} w:val="single" w:sz="4"/>`)
    .join('');
  const body = blocks
    .map(b => {
      if (b.kind === 'h') {
        return para(b.text, Math.max(24, 40 - b.level * 6), true);
      }
      if (b.kind === 'p') {
        return para(b.text);
      }
      const cols = Math.max(1, ...b.rows.map(r => r.length));
      const rows = b.rows.map(
        (r, i) =>
          `<w:tr>${Array.from({length: cols}, (_, c) => `<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/></w:tcPr>${para(r[c] ?? '', 20, i === 0)}</w:tc>`).join('')}</w:tr>`,
      );
      return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${border}</w:tblBorders></w:tblPr><w:tblGrid>${'<w:gridCol/>'.repeat(cols)}</w:tblGrid>${rows.join('')}</w:tbl><w:p/>`;
    })
    .join('');
  return pack(
    {
      'word/document.xml': `<w:document ${W}><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body></w:document>`,
    },
    [['word/document.xml', 'wordprocessingml.document.main']],
    'word/document.xml',
  );
}

const colName = (i: number): string =>
  (i >= 26 ? colName(Math.floor(i / 26) - 1) : '') +
  String.fromCharCode(65 + (i % 26));

function xlsx(blocks: Block[]) {
  let sheets = blocks.flatMap(b => (b.kind === 'table' ? [b.rows] : []));
  if (!sheets.length) {
    sheets = [blocks.flatMap(b => (b.kind === 'table' ? [] : [[b.text]]))];
  }
  const NS =
    'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
  const cell = (v: string, ref: string) => {
    if (/^=(SUM|AVERAGE|MIN|MAX)\([A-Z0-9:]+\)$/i.test(v)) {
      return `<c r="${ref}"><f>${v.slice(1)}</f></c>`;
    }
    // plain or comma-grouped numbers; leading zeros and long IDs stay text
    const n = v.replace(/,(?=\d{2,3}\b)/g, '');
    if (/^-?(0|[1-9]\d{0,14})(\.\d+)?$/.test(n)) {
      return `<c r="${ref}"><v>${n}</v></c>`;
    }
    return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  };
  const files: Record<string, string> = {
    'xl/workbook.xml': `<workbook ${NS} xmlns:r="${REL}"><sheets>${sheets.map((_, i) => `<sheet name="Sheet${i + 1}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': rels(
      sheets.map((_, i) => ['worksheet', `worksheets/sheet${i + 1}.xml`]),
    ),
  };
  const types: [string, string][] = [
    ['xl/workbook.xml', 'spreadsheetml.sheet.main'],
  ];
  sheets.forEach((rows, i) => {
    const path = `xl/worksheets/sheet${i + 1}.xml`;
    files[path] =
      `<worksheet ${NS}><cols><col min="1" max="26" width="18" customWidth="1"/></cols><sheetData>${rows
        .map(
          (r, y) =>
            `<row r="${y + 1}">${r.map((v, x) => cell(v, colName(x) + (y + 1))).join('')}</row>`,
        )
        .join('')}</sheetData></worksheet>`;
    types.push([path, 'spreadsheetml.worksheet']);
  });
  return pack(files, types, 'xl/workbook.xml');
}

function pptx(blocks: Block[]) {
  const slides: {title: string; lines: string[]}[] = [];
  for (const b of blocks) {
    const last = slides[slides.length - 1];
    if (b.kind === 'h') {
      slides.push({title: b.text, lines: []});
      continue;
    }
    const lines = (
      b.kind === 'p' ? [b.text] : b.rows.map(r => r.join('  |  '))
    ).flatMap(t => t.match(/.{1,90}(\s|$)|.{1,90}/g) ?? []);
    for (const line of lines) {
      const s = slides[slides.length - 1];
      if (!s || s.lines.length >= 7) {
        slides.push({title: s?.title ?? last?.title ?? 'Notes', lines: [line]});
      } else {
        s.lines.push(line);
      }
    }
  }
  const NS = `xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${REL}" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"`;
  const tree = (s: string) =>
    `<p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${s}</p:spTree></p:cSld>`;
  const box = (
    id: number,
    y: number,
    h: number,
    size: number,
    lines: string[],
  ) =>
    `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="T${id}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="609600" y="${y}"/><a:ext cx="10972800" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr wrap="square"><a:normAutofit/></a:bodyPr>${(lines.length ? lines : ['']).map(l => `<a:p><a:r><a:rPr lang="en-US" sz="${size}"/><a:t>${esc(l)}</a:t></a:r></a:p>`).join('')}</p:txBody></p:sp>`;
  const color = (n: string, v: string) =>
    `<a:${n}><a:srgbClr val="${v}"/></a:${n}>`;
  const font =
    '<a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/>';
  const fill = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
  const theme = `<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="T"><a:themeElements><a:clrScheme name="C">${['dk1:000000', 'lt1:FFFFFF', 'dk2:1F2937', 'lt2:EEEEEE', 'accent1:2563EB', 'accent2:DC2626', 'accent3:16A34A', 'accent4:9333EA', 'accent5:0891B2', 'accent6:EA580C', 'hlink:0000EE', 'folHlink:551A8B'].map(c => color(c.split(':')[0], c.split(':')[1])).join('')}</a:clrScheme><a:fontScheme name="F"><a:majorFont>${font}</a:majorFont><a:minorFont>${font}</a:minorFont></a:fontScheme><a:fmtScheme name="S"><a:fillStyleLst>${fill.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${`<a:ln>${fill}</a:ln>`.repeat(3)}</a:lnStyleLst><a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${fill.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
  const files: Record<string, string> = {
    'ppt/presentation.xml': `<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 2}"/>`).join('')}</p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`,
    'ppt/_rels/presentation.xml.rels': rels([
      ['slideMaster', 'slideMasters/m.xml'],
      ...slides.map((_, i): [string, string] => ['slide', `slides/s${i}.xml`]),
    ]),
    'ppt/slideMasters/m.xml': `<p:sldMaster ${NS}>${tree('')}<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`,
    'ppt/slideMasters/_rels/m.xml.rels': rels([
      ['slideLayout', '../slideLayouts/l.xml'],
      ['theme', '../theme/t.xml'],
    ]),
    'ppt/slideLayouts/l.xml': `<p:sldLayout ${NS} type="blank">${tree('')}</p:sldLayout>`,
    'ppt/slideLayouts/_rels/l.xml.rels': rels([
      ['slideMaster', '../slideMasters/m.xml'],
    ]),
    'ppt/theme/t.xml': theme,
  };
  const types: [string, string][] = [
    ['ppt/presentation.xml', 'presentationml.presentation.main'],
    ['ppt/slideMasters/m.xml', 'presentationml.slideMaster'],
    ['ppt/slideLayouts/l.xml', 'presentationml.slideLayout'],
    ['ppt/theme/t.xml', 'theme'],
  ];
  slides.forEach((s, i) => {
    files[`ppt/slides/s${i}.xml`] =
      `<p:sld ${NS}>${tree(box(2, 365760, 1005840, 3200, [s.title]) + box(3, 1554480, 4846320, 2000, s.lines))}</p:sld>`;
    files[`ppt/slides/_rels/s${i}.xml.rels`] = rels([
      ['slideLayout', '../slideLayouts/l.xml'],
    ]);
    types.push([`ppt/slides/s${i}.xml`, 'presentationml.slide']);
  });
  return pack(files, types, 'ppt/presentation.xml');
}

function pdf(blocks: Block[]) {
  const all = blocks.flatMap(b =>
    b.kind === 'table'
      ? b.rows.map(r => ({text: r.join('  |  '), size: 11}))
      : [{text: b.text, size: b.kind === 'h' ? 16 : 11}],
  );
  const pages: string[] = [''];
  let y = 800;
  for (const {text, size} of all) {
    const t = text
      .replace(/•/g, '-')
      .replace(/[‘’]/g, "'")
      .replace(/[“”]/g, '"')
      .replace(/[–—]/g, '-')
      .replace(/₹/g, 'Rs ');
    if (/[^\t\x20-\x7E\xA0-\xFF]/.test(t)) {
      throw new Error(
        'PDF export supports English/Latin text only. Choose Word for this message.',
      );
    }
    const max = Math.floor(495 / (size * 0.55));
    const words = t.match(
      new RegExp(`.{1,${max}}(\\s|$)|.{1,${max}}`, 'g'),
    ) ?? [''];
    for (const w of words) {
      if (y < 50) {
        pages.push('');
        y = 800;
      }
      pages[pages.length - 1] +=
        `BT /F1 ${size} Tf 50 ${y} Td (${w.replace(/[\\()]/g, '\\$&')}) Tj ET\n`;
      y -= size * 1.5;
    }
    y -= 4;
  }
  const objs = [
    '<</Type/Catalog/Pages 2 0 R>>',
    `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}]>>`,
    '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>',
  ];
  pages.forEach((c, i) => {
    objs.push(
      `<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 3 0 R>>>>/Contents ${5 + i * 2} 0 R>>`,
    );
    objs.push(`<</Length ${c.length}>>stream\n${c}endstream`);
  });
  let out = '%PDF-1.4\n';
  const offsets = objs.map((o, i) => {
    const at = out.length;
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return at;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Size ${objs.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
  return Uint8Array.from(out, ch => ch.charCodeAt(0));
}

export function buildDocument(markdown: string, format: DocFormat): Uint8Array {
  const blocks = parseMarkdown(markdown);
  if (!blocks.length) {
    throw new Error('Nothing to export.');
  }
  return {pdf, docx, xlsx, pptx}[format](blocks);
}
