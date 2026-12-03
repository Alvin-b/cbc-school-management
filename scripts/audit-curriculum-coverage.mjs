/**
 * Cross-check public/cbc-curriculum.json against every sub-strand in the full
 * curriculum database. Distinguishes:
 *   - source-empty: the database itself has no content for that field
 *   - extraction-lost: the database has content but the generated JSON does not
 *
 * Run: node scripts/audit-curriculum-coverage.mjs [path-to-curriculum.db]
 * Outputs: curriculum-source/curriculum-audit.csv
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const DB = process.argv[2]
  || process.env.CURRICULUM_DB
  || 'C:/Users/NEXTGEN/Desktop/curriculum-data-integration/data/curriculum.db';
const JSON_SOURCE = path.join(ROOT, 'public', 'cbc-curriculum.json');
const OUT = path.join(ROOT, 'curriculum-source', 'curriculum-audit.csv');
const SQLITE = process.env.SQLITE3_BIN || 'sqlite3';

const query = (sql) => {
  const raw = execFileSync(SQLITE, ['-json', DB, sql], {
    maxBuffer: 128 * 1024 * 1024,
    encoding: 'utf8',
  }).trim();
  return raw ? JSON.parse(raw) : [];
};

const clean = (value) => String(value || '')
  .replace(/\r\n?/g, '\n')
  .replace(/[ \t]+/g, ' ')
  .replace(/\n{2,}/g, '\n')
  .trim();
const norm = (value) => clean(value).toLowerCase();
const normKey = (value) => norm(value)
  .replace(/[‐‑‒–—-]/g, ' ')
  .replace(/[^\p{L}\p{N}\s]/gu, '')
  .replace(/\s+/g, ' ')
  .trim();
const canonicalStrand = (value) => {
  const label = clean(value);
  return label.toLowerCase() === 'measurements' ? 'Measurement' : label;
};
const parseList = (value) => {
  if (Array.isArray(value)) return value.map(clean).filter(Boolean);
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.map(clean).filter(Boolean) : [];
    } catch { return []; }
  }
  return [];
};
const subjectIdFor = (name, gradeNum) => {
  const n = norm(name);
  if (n.startsWith('mathematical')) return 'math_p';
  if (n === 'mathematics') return gradeNum <= 6 ? 'math_p' : 'math';
  if (n.startsWith('english language')) return 'eng_p';
  if (n === 'english') return gradeNum <= 6 ? 'eng_p' : 'eng';
  if (n.startsWith('kiswahili language')) return 'kis_p';
  if (n === 'kiswahili') return gradeNum <= 6 ? 'kis_p' : 'kis';
  if (n.startsWith('environmental')) return 'env_p';
  if (n.startsWith('christian religious')) return gradeNum <= 6 ? 'rel_p' : 'reled';
  if (n.startsWith('islamic religious') || n.startsWith('hindu religious')) return gradeNum <= 6 ? 'rel_p' : '';
  if (n === 'creative activities' || n.startsWith('creative activities and')) return 'crt_p';
  if (n === 'creative arts') return gradeNum <= 6 ? 'crt_p' : 'arts';
  if (n.startsWith('creative arts and sports')) return 'arts';
  if (n.startsWith('agriculture')) return 'agri';
  if (n === 'integrated science') return 'isci';
  if (n === 'social studies') return 'sost';
  if (n === 'pre-technical studies') return 'ptech';
  if (n === 'indigenous languages') return 'indig_p';
  if (n === 'arabic') return 'arabic';
  if (n === 'french') return 'french';
  if (n === 'mandarin chinese') return 'chinese';
  if (n === 'german') return 'german';
  if (n === 'music') return 'music';
  return '';
};

const dbRows = query(`
  SELECT ss.id, ss.name AS sub_strand, ss.outcomes_raw, ss.experiences_raw, ss.inquiry_raw,
         s.name AS strand, g.display AS grade, g.num AS grade_num, sub.name AS subject_name,
         (SELECT count(*) FROM outcomes o WHERE o.sub_strand_id = ss.id) AS outcome_count,
         (SELECT count(*) FROM learning_experiences le WHERE le.sub_strand_id = ss.id) AS experience_count,
         (SELECT count(*) FROM inquiry_questions iq WHERE iq.sub_strand_id = ss.id) AS inquiry_count
  FROM sub_strands ss
  LEFT JOIN strands s ON s.id = ss.strand_id
  LEFT JOIN grades g ON g.id = ss.grade_id
  LEFT JOIN documents d ON d.id = ss.document_id
  LEFT JOIN subjects sub ON sub.id = d.subject_id
  WHERE ss.name IS NOT NULL AND trim(ss.name) <> ''
`);

const payload = JSON.parse(fs.readFileSync(JSON_SOURCE, 'utf8'));
const records = Array.isArray(payload) ? payload : payload.records || [];
const keyOf = (grade, subject, strand, subStrand) =>
  `${norm(grade)}|${subject}|${normKey(canonicalStrand(strand))}|${normKey(subStrand)}`;
const byKey = new Map();
const byDbId = new Map();
for (const r of records) {
  const key = keyOf(r.grade, r.subject_id, r.strand, r.sub_strand);
  if (!byKey.has(key)) byKey.set(key, []);
  byKey.get(key).push(r);
  for (const id of r.source_db_ids || []) byDbId.set(Number(id), r);
}

const meaningfulRaw = (raw) => clean(raw)
  .split('\n')
  .map((line) => line.replace(/^(?:[a-z]\)|[a-z]\.|\d+[.)]|[•●\-–*])\s*/i, '').trim())
  .filter((line) => line.length > 2)
  .filter((line) => !/^(by the end|the learner|should be able|specific learning|learning experiences|key inquiry|suggested learning|suggested key)/i.test(line))
  .length > 0;
const sourceHas = (raw, count) => meaningfulRaw(raw) || Number(count) > 0;
const audit = [];
for (const row of dbRows) {
  const subjectId = subjectIdFor(row.subject_name, Number(row.grade_num) || 0);
  if (!subjectId) continue;
  const key = keyOf(row.grade, subjectId, row.strand, row.sub_strand);
  const matches = byDbId.has(Number(row.id)) ? [byDbId.get(Number(row.id))] : (byKey.get(key) || []);
  const experiences = matches.flatMap((r) => parseList(r.experiences));
  const outcomes = matches.flatMap((r) => parseList(r.outcomes));
  const inquiry = matches.flatMap((r) => parseList(r.inquiry));
  const sourceOutcome = sourceHas(row.outcomes_raw, row.outcome_count);
  const sourceExperience = sourceHas(row.experiences_raw, row.experience_count);
  const sourceInquiry = sourceHas(row.inquiry_raw, row.inquiry_count);
  const status = [];
  if (!matches.length) status.push('record-missing');
  if (sourceExperience && !experiences.length) status.push('experience-extraction-lost');
  if (sourceOutcome && !outcomes.length) status.push('outcome-extraction-lost');
  if (sourceInquiry && !inquiry.length) status.push('inquiry-extraction-lost');
  if (!sourceExperience) status.push('source-experience-empty');
  if (!sourceOutcome) status.push('source-outcome-empty');
  if (!sourceInquiry) status.push('source-inquiry-empty');
  audit.push({
    db_id: row.id,
    grade: row.grade,
    subject_id: subjectId,
    subject_name: row.subject_name,
    strand: row.strand,
    sub_strand: row.sub_strand,
    json_matches: matches.length,
    json_outcomes: outcomes.length,
    json_experiences: experiences.length,
    json_inquiry: inquiry.length,
    status: status.join('; '),
  });
}

const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
const lines = [
  ['db_id', 'grade', 'subject_id', 'subject_name', 'strand', 'sub_strand', 'json_matches',
    'json_outcomes', 'json_experiences', 'json_inquiry', 'status'].map(esc).join(','),
  ...audit.map((r) => Object.values(r).map(esc).join(',')),
];
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, `\ufeff${lines.join('\r\n')}`);

const count = (label) => audit.filter((r) => r.status.includes(label)).length;
console.log(`Database sub-strands audited: ${audit.length}`);
console.log(`  source experience empty: ${count('source-experience-empty')}`);
console.log(`  experience extraction lost: ${count('experience-extraction-lost')}`);
console.log(`  source outcome empty: ${count('source-outcome-empty')}`);
console.log(`  outcome extraction lost: ${count('outcome-extraction-lost')}`);
console.log(`  source inquiry empty: ${count('source-inquiry-empty')}`);
console.log(`  inquiry extraction lost: ${count('inquiry-extraction-lost')}`);
console.log(`  no JSON record: ${count('record-missing')}`);
console.log(OUT);
