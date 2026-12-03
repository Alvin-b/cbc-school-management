import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { basename } from 'node:path';

const index = JSON.parse(readFileSync('public/kicd-design-index-clean.json', 'utf8'));
mkdirSync('kicd-pdfs', { recursive: true });

const levelFor = (grade) => {
  const n = Number(String(grade).match(/\d+/)?.[0] || 0);
  if (n >= 1 && n <= 3) return 'Lower Primary';
  if (n >= 4 && n <= 6) return 'Upper Primary';
  if (n >= 7) return 'Junior School';
  return 'Primary';
};

const appSubjectId = (grade, key) => {
  const n = Number(String(grade).match(/\d+/)?.[0] || 0);
  if (n <= 6) {
    if (key === 'math') return 'math_p';
    if (key === 'eng') return 'eng_p';
    if (key === 'kis') return 'kis_p';
    if (key === 'env') return 'env_p';
    if (key === 'arts' || key === 'crt') return 'crt_p';
    if (key === 'rel') return 'rel_p';
    if (key === 'indig') return 'indig_p';
    return key;
  }
  if (key === 'math') return 'math';
  if (key === 'eng') return 'eng';
  if (key === 'kis') return 'kis';
  if (key === 'rel') return 'reled';
  return key;
};

function parseSummary(text) {
  const lines = text.split(/\r?\n/);
  const starts = [];
  for (let i = 0; i < lines.length; i++) {
    if (/SUMMARY OF STRANDS/i.test(lines[i])) starts.push(i);
  }
  let start = -1;
  for (const i of starts) {
    const window = lines.slice(i, i + 8).join(' ');
    if (!/\.{5,}/.test(window) && /Strand/i.test(window)) { start = i; break; }
  }
  if (start < 0 && starts.length) start = starts[starts.length - 1];
  if (start < 0) return { strands: [], records: [] };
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
  const records = [];
  for (const s of subs) {
    const strand = strandNames[Number(s.prefix) - 1] || `Strand ${s.prefix}`;
    records.push({ strand, sub_strand: s.sub });
  }
  return { strands: strandNames, records };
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
  const records = [];
  for (const s of subs) {
    const strand = strandNames[Number(s.prefix) - 1] || `Strand ${s.prefix}`;
    records.push({ strand, sub_strand: s.sub });
  }
  return records;
}

const results = [];
let downloaded = 0, parsed = 0, failed = [];

for (const item of index.items) {
  const safeGrade = String(item.grade).replace(/\s+/g, '');
  const pdfName = `${safeGrade}-${item.subjectKey}-${item.fileId}.pdf`;
  const pdfPath = `kicd-pdfs/${pdfName}`;
  try {
    if (!existsSync(pdfPath)) {
      let ok = false;
      for (let attempt = 1; attempt <= 3 && !ok; attempt++) {
        try {
          const res = await fetch(item.downloadUrl, { redirect: 'follow' });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const buf = Buffer.from(await res.arrayBuffer());
          if (buf.length < 1000) throw new Error(`tiny file ${buf.length}`);
          writeFileSync(pdfPath, buf);
          downloaded++;
          console.log(`downloaded ${pdfName} (${buf.length} bytes)`);
          ok = true;
        } catch (e) {
          console.error(`download attempt ${attempt} failed for ${pdfName}:`, e.message);
          if (attempt === 3) throw e;
        }
      }
    }
    const text = execFileSync('pdftotext', ['-layout', '-enc', 'UTF-8', pdfPath, '-'], { maxBuffer: 64 * 1024 * 1024 }).toString('utf8');
    let { records } = parseSummary(text);
    if (!records.length) {
      records = parseFullText(text);
      if (records.length) console.log(`parsed ${pdfName} via full-text fallback: ${records.length} records`);
    }
    if (!records.length) {
      console.error(`no strand table found in ${pdfName}`);
      failed.push({ ...item, reason: 'no strand table' });
      continue;
    }
    const subjectId = appSubjectId(item.grade, item.subjectKey);
    const prefix = `${item.grade.replace(/\s+/g, '').toLowerCase()}_${subjectId}_${item.fileId.slice(0, 6)}`;
    for (let i = 0; i < records.length; i++) {
      const r = records[i];
      results.push({
        id: `cbc_${prefix}_${i}`,
        category: 'regular',
        level: levelFor(item.grade),
        grade: item.grade,
        subject_id: subjectId,
        subject_name: item.subject,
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
        source_url: item.downloadUrl,
        source_title: `KICD ${item.subject} ${item.grade} Curriculum Design (rationalised 2024)`,
        version_label: 'rationalised-2024',
        version_date: '2024',
        last_checked_at: new Date().toISOString().slice(0, 10),
        verified: 'verified',
      });
    }
    parsed++;
    console.log(`parsed ${pdfName}: ${records.length} strand/sub-strand records`);
  } catch (e) {
    console.error(`FAILED ${pdfName}:`, e.message);
    failed.push({ ...item, reason: e.message });
  }
}

writeFileSync('public/cbc-curriculum-full.json', JSON.stringify({
  meta: {
    generated_at: new Date().toISOString(),
    source: 'https://kicd.ac.ke/cbc-materials/curriculum-designs/regular-curriculum-designs/',
    mirror: 'https://arena.co.ke/curriculum-designs',
    version: 'rationalised-2024',
    record_count: results.length,
    note: 'Strand and sub-strand names extracted programmatically from the official KICD rationalised curriculum designs (PDF text, summary table). Each record is provenance-tagged; outcomes/experiences are not included in this extract.',
  },
  records: results,
}, null, 2));

console.log(`\nDONE downloaded=${downloaded} parsed=${parsed} records=${results.length} failed=${failed.length}`);
if (failed.length) {
  writeFileSync('kicd-pdfs/failed.json', JSON.stringify(failed, null, 2));
  for (const f of failed) console.log('FAILED', f.grade, f.subject, f.reason);
}