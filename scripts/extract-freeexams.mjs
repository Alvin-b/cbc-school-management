import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

mkdirSync('kicd-pdfs', { recursive: true });

const subjects = [
  { slug: 'ENGLISH-LANGUAGE', subject_id: 'eng_p', subject_name: 'English Language' },
  { slug: 'MATHEMATICS', subject_id: 'math_p', subject_name: 'Mathematics' },
  { slug: 'KISWAHILI', subject_id: 'kis_p', subject_name: 'Kiswahili / KSL' },
  { slug: 'SCIENCE', subject_id: 'env_p', subject_name: 'Environmental Activities (Science & Technology)' },
  { slug: 'SOCIAL-STUDIES', subject_id: 'sost', subject_name: 'Social Studies' },
  { slug: 'CRE', subject_id: 'rel_p', subject_name: 'Religious Education' },
  { slug: 'AGRICULTURE', subject_id: 'agri', subject_name: 'Agriculture and Nutrition' },
  { slug: 'CREATIVE-ARTS', subject_id: 'crt_p', subject_name: 'Creative Arts & Movement' },
];

function parseSummary(text) {
  const lines = text.split(/\r?\n/);
  const starts = [];
  for (let i = 0; i < lines.length; i++) if (/SUMMARY OF STRANDS/i.test(lines[i])) starts.push(i);
  let start = -1;
  for (const i of starts) {
    const window = lines.slice(i, i + 8).join(' ');
    if (!/\.{5,}/.test(window) && /Strand/i.test(window)) { start = i; break; }
  }
  if (start < 0 && starts.length) start = starts[starts.length - 1];
  if (start < 0) return [];
  const summaryLines = [];
  for (let i = start; i < lines.length; i++) {
    const line = lines[i];
    if (i > start && (/Specific Learning|Suggested Learning|APPENDIX/i.test(line))) break;
    summaryLines.push(line);
  }
  const strandNames = [];
  const subs = [];
  for (const line of summaryLines) {
    const parts = line.trim().split(/\s{2,}/).map((s) => s.trim()).filter(Boolean);
    for (const part of parts) {
      const m = part.match(/^(\d+)\.(\d+)\s+(.+)$/);
      if (!m) {
        if (!/^SUMMARY|^Strand$|^Sub Strand$/i.test(part)) {
          const name = part.replace(/^\d+\.0\s*/, '').replace(/\s+/g, ' ').trim();
          if (name && !strandNames.includes(name)) strandNames.push(name);
        }
        continue;
      }
      if (m[2] === '0') {
        const name = m[3].replace(/\s+/g, ' ').trim();
        if (name && !strandNames.includes(name)) strandNames.push(name);
        continue;
      }
      let name = m[3].replace(/\([^)]*lessons?[^)]*\)/i, '').replace(/\s+/g, ' ').trim();
      if (name && name.length >= 2 && !subs.some((s) => s.prefix === m[1] && s.sub === name)) {
        subs.push({ prefix: m[1], sub: name });
      }
    }
  }
  return subs.map((s) => ({ strand: strandNames[Number(s.prefix) - 1] || `Strand ${s.prefix}`, sub_strand: s.sub }));
}

function parseFullText(text) {
  const strandNames = [];
  const strandRe = /(?:STRAND\s*)?(\d+)\.0\s*:?\s*([A-Z][A-Za-z0-9&/\s]{2,80})/g;
  let sm;
  while ((sm = strandRe.exec(text)) !== null) {
    const n = Number(sm[1]);
    let name = sm[2].split(/\s{2,}|\r?\n/)[0].replace(/\s+/g, ' ').trim();
    name = name.replace(/\b(STRAND|SUB\s*STRAND|LESSONS?)\b/gi, '').replace(/\s+/g, ' ').trim();
    if (name && name.length >= 2 && !strandNames[n - 1]) strandNames[n - 1] = name;
  }
  const subs = [];
  const subRe = /(?<!\d)(\d+)\.(\d+)\.?\s+([A-Za-z][^\n]{2,90})/g;
  let m;
  while ((m = subRe.exec(text)) !== null) {
    if (m[2] === '0') continue;
    let name = m[3].split(/\s{2,}/)[0].replace(/\([^)]*lessons?[^)]*\)/i, '').replace(/\s+/g, ' ').trim();
    if (!name || name.length < 2) continue;
    if (/^(lessons?|strand|sub|specific|suggested|assessment|learning|outcomes?|experiences?)$/i.test(name)) continue;
    if (!subs.some((s) => s.prefix === m[1] && s.sub === name)) subs.push({ prefix: m[1], sub: name });
  }
  return subs.map((s) => ({ strand: strandNames[Number(s.prefix) - 1] || `Strand ${s.prefix}`, sub_strand: s.sub }));
}

const results = [];
let failed = [];

for (const grade of [4, 5, 6]) {
  for (const s of subjects) {
    const url = `https://freeexams.co.ke/wp-content/uploads/2024/11/GRADE-${grade}-${s.slug}-Curriculum-Designs.pdf`;
    const pdfPath = `kicd-pdfs/freeexams-Grade${grade}-${s.slug}.pdf`;
    try {
      if (!existsSync(pdfPath)) {
        const res = await fetch(url, { redirect: 'follow' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length < 1000) throw new Error(`tiny file ${buf.length}`);
        writeFileSync(pdfPath, buf);
        console.log(`downloaded Grade${grade} ${s.slug} (${buf.length} bytes)`);
      }
      const text = execFileSync('pdftotext', ['-layout', '-enc', 'UTF-8', pdfPath, '-'], { maxBuffer: 64 * 1024 * 1024 }).toString('utf8');
      let records = parseSummary(text);
      const fullRecords = parseFullText(text);
      if (!records.length || (records.length < 3 && fullRecords.length > records.length)) records = fullRecords;
      if (!records.length) {
        failed.push({ grade, subject: s.slug, reason: 'no strand table' });
        console.error(`no strand table Grade${grade} ${s.slug}`);
        continue;
      }
      const prefix = `grade${grade}_${s.subject_id}_freeexams`;
      records.forEach((r, i) => results.push({
        id: `cbc_${prefix}_${i}`,
        category: 'regular',
        level: 'Upper Primary',
        grade: `Grade ${grade}`,
        subject_id: s.subject_id,
        subject_name: s.subject_name,
        strand: r.strand,
        sub_strand: r.sub_strand,
        outcomes: '[]',
        experiences: '[]',
        competencies: '[]',
        standards: '[]',
        inquiry: '[]',
        resources: '[]',
        inclusive: '',
        suggested_lessons: null,
        origin: 'kicd',
        status: 'active',
        source_url: url,
        source_title: `KICD ${s.subject_name} Grade ${grade} Curriculum Design (rationalised 2024)`,
        version_label: 'rationalised-2024',
        version_date: '2024',
        last_checked_at: new Date().toISOString().slice(0, 10),
        verified: 'verified',
      }));
      console.log(`parsed Grade${grade} ${s.slug}: ${records.length} records`);
    } catch (e) {
      failed.push({ grade, subject: s.slug, reason: e.message });
      console.error(`FAILED Grade${grade} ${s.slug}:`, e.message);
    }
  }
}

writeFileSync('public/cbc-curriculum-freeexams.json', JSON.stringify({
  meta: {
    generated_at: new Date().toISOString(),
    source: 'https://freeexams.co.ke/',
    note: 'KICD rationalised 2024 curriculum design PDFs mirrored by FreeExams; summary tables parsed with pdftotext.',
    record_count: results.length,
  },
  records: results,
}, null, 2));
console.log(`DONE records=${results.length} failed=${failed.length}`);
if (failed.length) writeFileSync('kicd-pdfs/freeexams-failed.json', JSON.stringify(failed, null, 2));