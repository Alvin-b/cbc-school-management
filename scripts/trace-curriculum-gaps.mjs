/**
 * Trace every Grade 1-9 sub-strand whose experiences are heading-only or empty
 * to its source PDF page, and propose the learning-experience block.
 *
 * This does not modify the seed. It writes evidence for classification:
 *   curriculum-source/gap-trace.csv
 *   curriculum-source/gap-evidence/<db-id>.txt
 *
 * Run: node scripts/trace-curriculum-gaps.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { PDFParse } from 'pdf-parse';

const ROOT = process.cwd();
const DB = process.env.CURRICULUM_DB
  || 'C:/Users/NEXTGEN/Desktop/curriculum-data-integration/data/curriculum.db';
const EVIDENCE = path.join(ROOT, 'curriculum-source', 'gap-evidence');
const OUT = path.join(ROOT, 'curriculum-source', 'gap-trace.csv');
const SQLITE = process.env.SQLITE3_BIN || 'sqlite3';

const query = (sql) => {
  const raw = execFileSync(SQLITE, ['-json', DB, sql], {
    maxBuffer: 128 * 1024 * 1024,
    encoding: 'utf8',
  }).trim();
  return raw ? JSON.parse(raw) : [];
};
const clean = (value) => String(value || '').replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').trim();
const clampPages = (start, end, total) => {
  const first = Math.max(1, Math.min(total, Number(start) || 1));
  const last = Math.max(first, Math.min(total, Number(end) || first));
  return [first, last];
};
const STOP = /^(core[- ]competencies|pertinent (and|&) contemporary|link to pertinent|values\s*:|link to values|link to other activity|assessment rubric|suggested key inquiry|key inquiry|strand\s+sub.?strand|specific learning outcomes?|suggested learning experiences?)/i;
const BULLET = /^[\uE000-\uF8FF\u2022\u25CF\u25AA\u25A0\u25E6\u2043\u2219●•]\s*/;
const QUESTION_START = /^(why|how|what|which|who|when|where|whose|is|are|do|does|can|could|should)\b/i;

const findHeading = (lines, target) => {
  const wanted = normKey(target);
  if (!wanted) return -1;
  for (let i = 0; i < lines.length; i += 1) {
    const window = lines.slice(i, i + 6).join(' ');
    if (normKey(window).includes(wanted)) return i;
  }
  return -1;
};

const normKey = (value) => clean(value).toLowerCase()
  .replace(/[‐‑‒–—-]/g, ' ')
  .replace(/[^\p{L}\p{N}\s]/gu, '')
  .replace(/\s+/g, ' ')
  .trim();

const extractExperiences = (text, target = '') => {
  const lines = clean(text).split('\n').map((line) => line.trim()).filter(Boolean);
  const heading = findHeading(lines, target);
  if (heading < 0) return [];
  const guided = /^(the learners? (are|is) guided to|mwanafunzi aelekezwe|wanafunzi waelekezwe|mwanafunzi:|wanafunzi):?$/i;
  let start = -1;
  for (let i = heading; i < lines.length; i += 1) {
    if (guided.test(lines[i])) { start = i; break; }
  }
  if (start < 0) return [];
  const items = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    const rawLine = lines[i];
    if (STOP.test(rawLine)) break;
    const isBullet = BULLET.test(rawLine);
    const line = rawLine.replace(BULLET, '').trim();
    if (!line) continue;
    if (items.length && !isBullet) {
      // A non-bullet line after the experience list is normally the inquiry
      // question or a page footnote. Stop when it looks like a question.
      const question = line.replace(/^\d+[.)]\s*/, '');
      if (QUESTION_START.test(question) || /\?$/.test(line)) break;
      // Otherwise it is a wrapped continuation of the previous bullet.
      items[items.length - 1] = `${items[items.length - 1]} ${line}`.replace(/\s+/g, ' ').trim();
      continue;
    }
    items.push(line);
  }
  return items
    .map((item) => item.replace(/\s+/g, ' ').replace(/[;,]\s*$/, '').trim())
    .filter((item) => item.length > 2);
};

const fileForDoc = (doc) => {
  const local = path.join(ROOT, 'kicd-pdfs', path.basename(String(doc.local_pdf || '')));
  if (fs.existsSync(local)) return local;
  const prefix = {
    17: 'Grade7-rel-', 37: 'Grade7-eng-', 38: 'Grade8-eng-',
    57: 'Grade7-indig-', 69: 'Grade2-kis-', 72: 'Grade6-kis-',
    92: 'Grade9-math-', 93: 'Grade7-ptech-', 94: 'Grade8-ptech-',
    105: 'Grade9-sost-',
  }[doc.doc_id];
  if (prefix) {
    const found = fs.readdirSync(path.join(ROOT, 'kicd-pdfs'))
      .find((name) => name.startsWith(prefix) && name.endsWith('.pdf'));
    if (found) return path.join(ROOT, 'kicd-pdfs', found);
  }
  const byName = {
    9: 'curriculum-source/pdf-cache/cre-grade-1.pdf',
    10: 'curriculum-source/pdf-cache/cre-grade-123.pdf',
    11: 'curriculum-source/pdf-cache/cre-grade-2.pdf',
    12: 'curriculum-source/pdf-cache/cre-grade-3.pdf',
    44: 'curriculum-source/pdf-cache/english-language-grade-6.pdf',
    81: 'curriculum-source/pdf-cache/mathematical-activities-grade-1.pdf',
    86: 'curriculum-source/pdf-cache/mathematics-grade-123.pdf',
  };
  return byName[doc.doc_id] ? path.join(ROOT, byName[doc.doc_id]) : '';
};

const rows = query(`
  SELECT ss.id, g.display AS grade, sub.name AS subject, d.id AS doc_id, d.title AS document,
         d.local_pdf, ss.page_start, ss.page_end, s.name AS strand, ss.name AS sub_strand,
         ss.outcomes_raw, ss.experiences_raw, ss.inquiry_raw
  FROM sub_strands ss
  LEFT JOIN strands s ON s.id = ss.strand_id
  LEFT JOIN grades g ON g.id = ss.grade_id
  LEFT JOIN documents d ON d.id = ss.document_id
  LEFT JOIN subjects sub ON sub.id = d.subject_id
  WHERE ss.name IS NOT NULL AND trim(ss.name) <> ''
    AND g.display IN ('Grade 1','Grade 2','Grade 3','Grade 4','Grade 5','Grade 6','Grade 7','Grade 8','Grade 9')
    AND sub.name NOT IN ('Language Activities','Biology','Physics','Chemistry','General Science')
    AND NOT EXISTS (SELECT 1 FROM learning_experiences le WHERE le.sub_strand_id = ss.id)
  ORDER BY g.num, sub.name, ss.id
`);

const pdfCache = new Map();
const getPages = async (file, pageNumbers) => {
  const key = `${file}:${pageNumbers.join(',')}`;
  if (pdfCache.has(key)) return pdfCache.get(key);
  const parser = new PDFParse({ data: fs.readFileSync(file) });
  const result = await parser.getText({ partial: pageNumbers });
  await parser.destroy();
  const pages = new Map();
  for (const page of result.pages) pages.set(Number(page.num), page.text || '');
  pdfCache.set(key, pages);
  return pages;
};

fs.mkdirSync(EVIDENCE, { recursive: true });
const byFile = new Map();
for (const row of rows) {
  const file = fileForDoc(row);
  if (!file || !fs.existsSync(file)) continue;
  if (!byFile.has(file)) byFile.set(file, []);
  byFile.get(file).push(row);
}

const pageText = new Map();
for (const [file, fileRows] of byFile) {
  const wanted = new Set();
  for (const row of fileRows) {
    const first = Math.max(1, Number(row.page_start) || 1);
    const last = Math.max(first, Number(row.page_end) || first);
    for (let page = first; page <= last + 1; page += 1) wanted.add(page);
  }
  const pages = await getPages(file, [...wanted].sort((a, b) => a - b));
  for (const [num, text] of pages) pageText.set(`${file}:${num}`, text);
}

const pageRange = (file, first, last) => {
  const out = [];
  for (let page = first; page <= last; page += 1) {
    const text = pageText.get(`${file}:${page}`);
    if (text) out.push(text);
  }
  return out.join('\n\n');
};

const fullCache = new Map();
const fullPages = async (file) => {
  if (fullCache.has(file)) return fullCache.get(file);
  const parser = new PDFParse({ data: fs.readFileSync(file) });
  const result = await parser.getText();
  await parser.destroy();
  const pages = new Map();
  for (const page of result.pages) pages.set(Number(page.num), page.text || '');
  fullCache.set(file, pages);
  return pages;
};

const locatePage = async (file, target, anchor) => {
  const wanted = normKey(target);
  if (!wanted) return 0;
  const pages = await fullPages(file);
  const candidates = [];
  for (const [num, text] of pages) {
    if (!normKey(text).includes(wanted)) continue;
    let score = 0;
    if (/\bguided to\b/i.test(text)) score += 10;
    if (/\blessons?\b/i.test(text)) score += 3;
    score -= Math.abs(num - Number(anchor || num)) / 10;
    candidates.push({ num, score });
  }
  candidates.sort((a, b) => b.score - a.score || a.num - b.num);
  return candidates[0]?.num || 0;
};

const trace = [];
for (const row of rows) {
  const file = fileForDoc(row);
  let excerpt = '';
  let proposed = [];
  let note = '';
  if (!file || !fs.existsSync(file)) {
    note = 'PDF not available locally';
  } else {
    const first = Math.max(1, Number(row.page_start) || 1);
    const last = Math.max(first, Number(row.page_end) || first);
    excerpt = pageRange(file, first, last);
    proposed = extractExperiences(excerpt, row.sub_strand);
    // Some tables continue onto the next page while page_end points at the
    // heading page only. Widen by one page if no experience block was found.
    if (!proposed.length) {
      const widened = pageRange(file, first, last + 1);
      const second = extractExperiences(widened, row.sub_strand);
      if (second.length) {
        proposed = second;
        excerpt = widened;
        note = 'experience block found on following page';
      }
    }
    if (!proposed.length) {
      const located = await locatePage(file, row.sub_strand, row.page_start);
      if (located) {
        const pages = await fullPages(file);
        excerpt = [pages.get(located) || '', pages.get(located + 1) || ''].join('\n\n');
        proposed = extractExperiences(excerpt, row.sub_strand);
        if (proposed.length) note = `heading located on PDF page ${located}`;
      }
    }
    if (!proposed.length) note = 'no experience block text found';
  }
  const evidence = `DB ID: ${row.id}\nGrade: ${row.grade}\nSubject: ${row.subject}\nDocument: ${row.doc_id} ${row.document}\nPages: ${row.page_start}-${row.page_end}\nStrand: ${row.strand || '(blank)'}\nSub-strand: ${row.sub_strand}\nRaw experience: ${JSON.stringify(row.experiences_raw || '')}\nProposed experiences: ${JSON.stringify(proposed, null, 2)}\nNote: ${note}\n\n===== PDF TEXT =====\n${excerpt}\n`;
  fs.writeFileSync(path.join(EVIDENCE, `${row.id}.txt`), evidence);
  trace.push({
    db_id: row.id, grade: row.grade, subject: row.subject,
    document: row.document || '', doc_id: row.doc_id,
    page_start: row.page_start, page_end: row.page_end,
    strand: row.strand || '', sub_strand: row.sub_strand,
    raw_experience: row.experiences_raw || '',
    proposed_experiences: proposed.length,
    note,
  });
}

const esc = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
const columns = ['db_id', 'grade', 'subject', 'document', 'doc_id', 'page_start', 'page_end', 'strand', 'sub_strand', 'raw_experience', 'proposed_experiences', 'note'];
fs.writeFileSync(OUT, `\ufeff${[columns.map(esc).join(','), ...trace.map((row) => columns.map((c) => esc(row[c])).join(','))].join('\r\n')}`);
console.log(`Traced ${trace.length} rows with no extracted learning experiences.`);
for (const row of trace) {
  console.log(`${row.db_id} | ${row.grade} | ${row.subject} | ${row.sub_strand} | proposed ${row.proposed_experiences} | ${row.note}`);
}
console.log(OUT);
console.log(EVIDENCE);
