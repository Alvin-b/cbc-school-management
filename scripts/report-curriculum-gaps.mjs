/**
 * List curriculum rows that only have a strand/sub-strand name but no
 * outcomes, learning experiences or inquiry questions.
 *
 * Run: node scripts/report-curriculum-gaps.mjs
 * Output: curriculum-source/curriculum-gaps.csv
 */
import fs from 'node:fs';
import path from 'node:path';

const SOURCE = path.join(process.cwd(), 'public', 'cbc-curriculum.json');
const OUT = path.join(process.cwd(), 'curriculum-source', 'curriculum-gaps.csv');

const payload = JSON.parse(fs.readFileSync(SOURCE, 'utf8'));
const rows = Array.isArray(payload) ? payload : payload.records || [];
const parseList = (value) => {
  if (Array.isArray(value)) return value.filter(Boolean);
  try {
    const parsed = JSON.parse(value || '[]');
    return Array.isArray(parsed) ? parsed.filter(Boolean) : [];
  } catch { return []; }
};
const isEmpty = (r) =>
  !parseList(r.outcomes).length &&
  !parseList(r.experiences).length &&
  !parseList(r.inquiry).length;

const gaps = rows.filter(isEmpty);
const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
const lines = [
  ['grade', 'subject_id', 'subject_name', 'strand', 'sub_strand', 'id', 'suggested_lessons'].map(esc).join(','),
  ...gaps.map((r) => [
    r.grade, r.subject_id, r.subject_name || r.subject_id, r.strand, r.sub_strand, r.id, r.suggested_lessons,
  ].map(esc).join(',')),
];
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, `\ufeff${lines.join('\r\n')}`);

const bySubject = {};
for (const r of gaps) bySubject[r.subject_id] = (bySubject[r.subject_id] || 0) + 1;
console.log(`Curriculum rows: ${rows.length}`);
console.log(`Rows with no outcomes/experiences/inquiry: ${gaps.length}`);
console.log(OUT);
for (const [subject, count] of Object.entries(bySubject).sort((a, b) => b[1] - a[1])) {
  console.log(`  ${subject}: ${count}`);
}
