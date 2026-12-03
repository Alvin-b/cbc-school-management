/**
 * Assess whether the curriculum seed has everything a scheme of work needs.
 *
 * Distinguishes:
 *   - JSON records that are ready for a scheme (outcomes + learning experiences)
 *   - records with outcomes but no learning experiences
 *   - empty skeleton records
 *   - database rows whose experiences were lost during extraction
 *   - database rows where the source PDF only contained a heading
 *
 * Run: node scripts/audit-scheme-content.mjs [path-to-curriculum.db]
 * Writes: curriculum-source/scheme-content-audit.csv
 *         curriculum-source/scheme-content-gaps.csv
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const DB = process.argv[2]
  || process.env.CURRICULUM_DB
  || 'C:/Users/NEXTGEN/Desktop/curriculum-data-integration/data/curriculum.db';
const JSON_SOURCE = path.join(ROOT, 'public', 'cbc-curriculum.json');
const OUT = path.join(ROOT, 'curriculum-source', 'scheme-content-audit.csv');
const GAPS = path.join(ROOT, 'curriculum-source', 'scheme-content-gaps.csv');
const SQLITE = process.env.SQLITE3_BIN || 'sqlite3';

const query = (sql) => {
  const raw = execFileSync(SQLITE, ['-json', DB, sql], {
    maxBuffer: 128 * 1024 * 1024,
    encoding: 'utf8',
  }).trim();
  return raw ? JSON.parse(raw) : [];
};
const clean = (value) => String(value || '').replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').trim();
const norm = (value) => clean(value).toLowerCase();
const normKey = (value) => norm(value)
  .replace(/[‐‑‒–—-]/g, ' ')
  .replace(/[^\p{L}\p{N}\s]/gu, '')
  .replace(/\s+/g, ' ')
  .trim();
const subjectKey = (name) => {
  const n = norm(name);
  if (n.startsWith('mathematical') || n === 'mathematics') return 'math';
  if (n.startsWith('english')) return 'english';
  if (n.startsWith('kiswahili')) return 'kiswahili';
  if (n.startsWith('christian')) return 'cre';
  if (n.startsWith('islamic') || n.startsWith('hindu')) return 'religious';
  if (n.startsWith('environmental')) return 'environmental';
  if (n.startsWith('creative')) return 'creative';
  if (n.startsWith('agriculture')) return 'agriculture';
  if (n.startsWith('integrated science')) return 'science';
  if (n.startsWith('social studies')) return 'social';
  if (n.startsWith('pre-technical')) return 'pretechnical';
  if (n.startsWith('indigenous')) return 'indigenous';
  return '';
};
/** The app only offers Grade 1-9 classes. Other source rows are reported separately. */
const supportedGrade = (grade) => /^Grade [1-9]$/i.test(clean(grade));
const parseList = (value) => {
  try {
    const parsed = typeof value === 'string' ? JSON.parse(value || '[]') : value;
    return Array.isArray(parsed) ? parsed.map((x) => clean(x)).filter(Boolean) : [];
  } catch { return []; }
};
const meaningfulExperienceLines = (raw) => clean(raw).split('\n')
  .map((line) => line.replace(/^(?:[a-z]\)|[a-z]\.|\d+[.)]|[•●\-–*])\s*/i, '').trim())
  .filter((line) => line.length > 2)
  .filter((line) => !/^(the learner|learner is guided|specific learning|learning experiences|suggested learning|by the end|should be able|mwanafunzi|kufikia mwisho)/i.test(line));
const rawHeadingOnly = (raw) => {
  const text = clean(raw);
  if (!text) return false;
  return meaningfulExperienceLines(text).length === 0
    && /^(the learner|learner is guided|specific learning|learning experiences|suggested learning|mwanafunzi|kufikia mwisho)/i.test(text);
};

const payload = JSON.parse(fs.readFileSync(JSON_SOURCE, 'utf8'));
const records = Array.isArray(payload) ? payload : payload.records || [];
const jsonBySource = new Map();
const jsonBySub = new Map();
for (const r of records) {
  for (const id of r.source_db_ids || []) jsonBySource.set(Number(id), r);
  const key = [
    norm(r.grade), subjectKey(r.subject_name || r.subject_id),
    normKey(r.sub_strand),
  ].join('|');
  if (!jsonBySub.has(key)) jsonBySub.set(key, []);
  jsonBySub.get(key).push(r);
}

const dbRows = query(`
  SELECT ss.id, ss.name AS sub_strand, ss.outcomes_raw, ss.experiences_raw, ss.inquiry_raw,
         s.name AS strand, g.display AS grade, g.num AS grade_num, sub.name AS subject_name
  FROM sub_strands ss
  LEFT JOIN strands s ON s.id = ss.strand_id
  LEFT JOIN grades g ON g.id = ss.grade_id
  LEFT JOIN documents d ON d.id = ss.document_id
  LEFT JOIN subjects sub ON sub.id = d.subject_id
  WHERE ss.name IS NOT NULL AND trim(ss.name) <> ''
`);

const experienceRows = new Map();
for (const row of query('SELECT sub_strand_id, text FROM learning_experiences ORDER BY sub_strand_id, seq')) {
  const id = Number(row.sub_strand_id);
  if (!experienceRows.has(id)) experienceRows.set(id, []);
  if (clean(row.text)) experienceRows.get(id).push(clean(row.text));
}

const audit = [];
const counts = {
  dbSubStrands: dbRows.length,
  dbSourceEmpty: 0,
  dbHeadingOnly: 0,
  dbExtractionLost: 0,
  dbCoveredByDuplicate: 0,
  dbExtracted: 0,
  outOfScope: 0,
};
for (const row of dbRows) {
  const subject = subjectKey(row.subject_name);
  const outOfScope = !subject || !supportedGrade(row.grade);
  if (outOfScope) {
    counts.outOfScope += 1;
    audit.push({
      db_id: row.id,
      grade: row.grade || '',
      subject: row.subject_name || '',
      strand: row.strand || '',
      sub_strand: row.sub_strand || '',
      source_experiences: 0,
      json_experiences: 0,
      status: 'out-of-app-scope',
    });
    continue;
  }
  const sourceLines = experienceRows.get(Number(row.id)) || [];
  const rawLines = meaningfulExperienceLines(row.experiences_raw);
  const sourceCount = Math.max(sourceLines.length, rawLines.length);
  const byId = jsonBySource.get(Number(row.id));
  const key = [norm(row.grade), subject, normKey(row.sub_strand)].join('|');
  const matches = byId ? [byId] : (jsonBySub.get(key) || []);
  const jsonExperiences = matches.flatMap((r) => parseList(r.experiences));
  let status = 'extracted';
  if (!sourceCount && !clean(row.experiences_raw)) { status = 'source-empty'; counts.dbSourceEmpty += 1; }
  else if (!sourceCount && rawHeadingOnly(row.experiences_raw)) { status = 'source-heading-only'; counts.dbHeadingOnly += 1; }
  else if (sourceCount && !jsonExperiences.length) {
    const duplicate = (jsonBySub.get(key) || []).some((r) => parseList(r.experiences).length);
    status = duplicate ? 'covered-by-duplicate' : 'extraction-lost';
    if (duplicate) counts.dbCoveredByDuplicate += 1;
    else counts.dbExtractionLost += 1;
  } else {
    counts.dbExtracted += 1;
  }
  audit.push({
    db_id: row.id,
    grade: row.grade || '',
    subject: row.subject_name || '',
    strand: row.strand || '',
    sub_strand: row.sub_strand || '',
    source_experiences: sourceCount,
    json_experiences: jsonExperiences.length,
    status,
  });
}

const jsonOutOfScope = records.filter((r) => !supportedGrade(r.grade)).length;
const jsonRows = records.filter((r) => supportedGrade(r.grade)).map((r) => {
  const outcomes = parseList(r.outcomes);
  const experiences = parseList(r.experiences);
  const inquiry = parseList(r.inquiry);
  const resources = parseList(r.resources);
  const assessment = parseList(r.assessment);
  let status = 'ready';
  if (!outcomes.length && !experiences.length && !inquiry.length) status = 'empty-skeleton';
  else if (!experiences.length && outcomes.length) status = 'missing-experiences';
  else if (!outcomes.length && experiences.length) status = 'missing-outcomes';
  else if (!experiences.length) status = 'missing-experiences';
  return {
    id: r.id,
    grade: r.grade || '',
    subject: r.subject_name || r.subject_id || '',
    strand: r.strand || '',
    sub_strand: r.sub_strand || '',
    outcomes: outcomes.length,
    experiences: experiences.length,
    inquiry: inquiry.length,
    resources: resources.length,
    assessment: assessment.length,
    source_db_ids: (r.source_db_ids || []).join('+'),
    status,
  };
});
const jsonCounts = {
  records: jsonRows.length,
  ready: jsonRows.filter((r) => r.status === 'ready').length,
  missingExperiences: jsonRows.filter((r) => r.status === 'missing-experiences').length,
  missingOutcomes: jsonRows.filter((r) => r.status === 'missing-outcomes').length,
  emptySkeletons: jsonRows.filter((r) => r.status === 'empty-skeleton').length,
  missingResources: jsonRows.filter((r) => !r.resources).length,
  missingAssessment: jsonRows.filter((r) => !r.assessment).length,
};

const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
const writeCsv = (file, rows, columns) => {
  const lines = [
    columns.map(esc).join(','),
    ...rows.map((r) => columns.map((c) => esc(r[c])).join(',')),
  ];
  fs.writeFileSync(file, `\ufeff${lines.join('\r\n')}`);
};
writeCsv(OUT, audit, ['db_id', 'grade', 'subject', 'strand', 'sub_strand', 'source_experiences', 'json_experiences', 'status']);
writeCsv(GAPS, jsonRows.filter((r) => r.status !== 'ready'), [
  'id', 'grade', 'subject', 'strand', 'sub_strand', 'outcomes', 'experiences',
  'inquiry', 'resources', 'assessment', 'source_db_ids', 'status',
]);

console.log(`Database sub-strands audited: ${counts.dbSubStrands}`);
console.log(`  experiences extracted: ${counts.dbExtracted}`);
console.log(`  source truly empty: ${counts.dbSourceEmpty}`);
console.log(`  source heading only (no body text): ${counts.dbHeadingOnly}`);
console.log(`  extraction lost: ${counts.dbExtractionLost}`);
console.log(`  covered by duplicate record: ${counts.dbCoveredByDuplicate}`);
console.log(`  outside the app's Grade 1-9 subjects: ${counts.outOfScope}`);
console.log('');
console.log(`Curriculum seed records: ${jsonCounts.records} (Grade 1-9; ${jsonOutOfScope} Pre-Primary records excluded)`);
console.log(`  ready for a scheme (outcomes + experiences): ${jsonCounts.ready}`);
console.log(`  missing learning experiences: ${jsonCounts.missingExperiences}`);
console.log(`  missing outcomes: ${jsonCounts.missingOutcomes}`);
console.log(`  empty skeletons: ${jsonCounts.emptySkeletons}`);
console.log(`  missing resources: ${jsonCounts.missingResources}`);
console.log(`  missing assessment: ${jsonCounts.missingAssessment}`);
console.log('');
console.log(OUT);
console.log(GAPS);
