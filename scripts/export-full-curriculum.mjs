/**
 * Rebuild public/cbc-curriculum.json from the full curriculum SQLite database.
 *
 * The earlier bundle import kept only the per-grade JSON extracts, and those
 * extracts left outcomes/experiences blank for many sub-strands. The SQLite
 * database has the parsed content, so this script merges it over the existing
 * seed without deleting any existing rows.
 *
 * Usage:
 *   node scripts/export-full-curriculum.mjs [path-to-curriculum.db]
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const DB = process.argv[2]
  || process.env.CURRICULUM_DB
  || 'C:/Users/NEXTGEN/Desktop/curriculum-data-integration/data/curriculum.db';
const SOURCE = path.join(ROOT, 'public', 'cbc-curriculum.json');
const BACKUP = path.join(ROOT, 'curriculum-source', 'cbc-curriculum-before-full-db.json');
const OVERRIDES_FILE = path.join(ROOT, 'curriculum-source', 'curriculum-overrides.json');
const SQLITE = process.env.SQLITE3_BIN || 'sqlite3';

if (!fs.existsSync(DB)) {
  console.error(`Curriculum database not found: ${DB}`);
  console.error('Pass the path: node scripts/export-full-curriculum.mjs <curriculum.db>');
  process.exit(1);
}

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

/** Hyphen/space/punctuation-insensitive key: "Self- Awareness" = "Self Awareness". */
const normKey = (value) => norm(value)
  .replace(/[‐‑‒–—-]/g, ' ')
  .replace(/[^\p{L}\p{N}\s]/gu, '')
  .replace(/\s+/g, ' ')
  .trim();

const canonicalStrand = (value) => {
  const label = clean(value);
  const key = label.toLowerCase();
  if (key === 'measurement' || key === 'measurements') return 'Measurement';
  return label;
};

const parseList = (value) => {
  if (Array.isArray(value)) return value.map(clean).filter(Boolean);
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.map(clean).filter(Boolean) : [];
    } catch {
      return [];
    }
  }
  return [];
};

const dedupe = (items) => {
  const seen = new Set();
  return items.filter((item) => {
    const key = norm(item);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

const splitRaw = (raw, { questions = false } = {}) => {
  const text = clean(raw);
  if (!text) return [];
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const out = [];
  for (const line of lines) {
    if (/^by the end/i.test(line)) continue;
    if (/^the learner/i.test(line)) continue;
    if (/^should be able/i.test(line)) continue;
    if (/^specific learning/i.test(line)) continue;
    if (/^learning experiences/i.test(line)) continue;
    if (/^key inquiry/i.test(line)) continue;
    if (/^\d+\.\d+\s/.test(line)) continue;
    const stripped = line.replace(/^(?:[a-z]\)|[a-z]\.|\d+[.)]|[•●\-–*])\s*/i, '').trim();
    if (stripped.length > 2) out.push(stripped);
  }
  if (questions) {
    const paragraph = out.join(' ');
    const parts = paragraph.split(/(?<=\?)/).map((s) => s.trim()).filter(Boolean);
    if (parts.length > out.length) return dedupe(parts);
  }
  return dedupe(out);
};

const listFor = (normalized, raw, options = {}) => {
  const items = dedupe((normalized || []).map(clean).filter(Boolean));
  return items.length ? items : splitRaw(raw, options);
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
  if (n.startsWith('islamic religious') || n.startsWith('hindu religious')) {
    return gradeNum <= 6 ? 'rel_p' : '';
  }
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

const levelFor = (gradeNum) => {
  if (gradeNum >= 1 && gradeNum <= 3) return 'Lower Primary';
  if (gradeNum >= 4 && gradeNum <= 6) return 'Upper Primary';
  if (gradeNum >= 7 && gradeNum <= 9) return 'Junior School';
  return '';
};

console.log(`Reading ${DB}`);
const rows = query(`
  SELECT ss.id, ss.name AS sub_strand, ss.lessons, ss.page_start, ss.page_end,
         ss.outcomes_raw, ss.experiences_raw, ss.inquiry_raw,
         s.name AS strand,
         g.display AS grade, g.num AS grade_num,
         d.title AS document_title, d.source_url, d.revised_year,
         sub.name AS subject_name
  FROM sub_strands ss
  LEFT JOIN strands s ON s.id = ss.strand_id
  LEFT JOIN grades g ON g.id = ss.grade_id
  LEFT JOIN documents d ON d.id = ss.document_id
  LEFT JOIN subjects sub ON sub.id = d.subject_id
  WHERE ss.name IS NOT NULL AND trim(ss.name) <> ''
  ORDER BY g.sort, sub.name, ss.id
`);

const outcomes = query('SELECT sub_strand_id, text FROM outcomes ORDER BY sub_strand_id, seq');
const experiences = query('SELECT sub_strand_id, text FROM learning_experiences ORDER BY sub_strand_id, seq');
const inquiries = query('SELECT sub_strand_id, text FROM inquiry_questions ORDER BY sub_strand_id, seq');
const appendix = query(`
  SELECT a.strand_name, a.substrand_name, a.assessment_methods, a.learning_resources,
         g.display AS grade, g.num AS grade_num, d.subject_id, sub.name AS subject_name
  FROM appendix_items a
  LEFT JOIN documents d ON d.id = a.document_id
  LEFT JOIN grades g ON g.id = a.grade_id
  LEFT JOIN subjects sub ON sub.id = d.subject_id
`);

const bySub = (list) => {
  const map = new Map();
  for (const item of list) {
    const id = Number(item.sub_strand_id);
    if (!map.has(id)) map.set(id, []);
    map.get(id).push(item.text);
  }
  return map;
};
const outcomeMap = bySub(outcomes);
const experienceMap = bySub(experiences);
const inquiryMap = bySub(inquiries);

const appendixKey = (grade, subjectId, strand, subStrand) => [
  norm(grade), String(subjectId || '').toLowerCase(),
  normKey(canonicalStrand(String(strand || '').replace(/^\s*\d+\.?\s*/, ''))),
  normKey(subStrand),
].join('|');
const appendixMap = new Map();
for (const a of appendix) {
  const subjectId = subjectIdFor(a.subject_name, Number(a.grade_num) || 0);
  if (!subjectId) continue;
  const key = appendixKey(a.grade, subjectId, a.strand_name, a.substrand_name);
  const previous = appendixMap.get(key);
  const score = String(a.assessment_methods || '').length + String(a.learning_resources || '').length;
  const previousScore = previous
    ? String(previous.assessment_methods || '').length + String(previous.learning_resources || '').length
    : -1;
  if (!previous || score > previousScore) appendixMap.set(key, a);
}

const dbRecords = [];
let skippedSubject = 0;
for (const r of rows) {
  const gradeNum = Number(r.grade_num) || 0;
  const subjectId = subjectIdFor(r.subject_name, gradeNum);
  const strand = canonicalStrand(r.strand);
  const subStrand = clean(r.sub_strand);
  if (!subjectId || !strand || !subStrand || !r.grade) {
    skippedSubject += 1;
    continue;
  }
  const appendixRow = appendixMap.get(appendixKey(r.grade, subjectId, r.strand, r.sub_strand));
  dbRecords.push({
    id: `db_${r.id}`,
    source_db_ids: [Number(r.id)],
    category: 'regular',
    level: levelFor(gradeNum),
    grade: clean(r.grade),
    subject_id: subjectId,
    subject_name: clean(r.subject_name),
    strand,
    sub_strand: subStrand,
    outcomes: JSON.stringify(listFor(outcomeMap.get(Number(r.id)), r.outcomes_raw)),
    experiences: JSON.stringify(listFor(experienceMap.get(Number(r.id)), r.experiences_raw)),
    competencies: '[]',
    standards: '[]',
    inquiry: JSON.stringify(listFor(inquiryMap.get(Number(r.id)), r.inquiry_raw, { questions: true })),
    resources: JSON.stringify(splitRaw(appendixRow?.learning_resources || '')),
    assessment: JSON.stringify(splitRaw(appendixRow?.assessment_methods || '')),
    inclusive: '',
    suggested_lessons: Number(r.lessons) || null,
    origin: 'kicd',
    status: 'active',
    source_url: clean(r.source_url),
    source_title: clean(r.document_title),
    version_label: 'full-db-2024',
    version_date: clean(r.revised_year) || '2024',
    last_checked_at: new Date().toISOString().slice(0, 10),
    verified: 'verified',
    page_start: r.page_start == null ? null : Number(r.page_start),
    page_end: r.page_end == null ? null : Number(r.page_end),
  });
}

const overrides = fs.existsSync(OVERRIDES_FILE)
  ? JSON.parse(fs.readFileSync(OVERRIDES_FILE, 'utf8'))
  : {};
let overrideCount = 0;
for (const record of dbRecords) {
  const patch = overrides[record.id.replace(/^db_/, '')];
  if (!patch) continue;
  for (const field of ['outcomes', 'experiences', 'inquiry', 'resources', 'assessment']) {
    if (Array.isArray(patch[field]) && !parseList(record[field]).length) {
      record[field] = JSON.stringify(patch[field]);
      overrideCount += 1;
    }
  }
  if (patch.source_url) record.source_url = patch.source_url;
  if (patch.source_title) record.source_title = patch.source_title;
}

console.log(`Database sub-strands: ${rows.length}; kept ${dbRecords.length}; skipped ${skippedSubject}`);
console.log(`  PDF overrides applied to fields: ${overrideCount}`);

const currentPayload = JSON.parse(fs.readFileSync(SOURCE, 'utf8'));
const current = Array.isArray(currentPayload) ? currentPayload : currentPayload.records || [];
const keyOf = (r) => `${norm(r.grade)}|${String(r.subject_id || '').toLowerCase()}|${normKey(canonicalStrand(r.strand))}|${normKey(r.sub_strand)}`;

const textSize = (list) => list.join(' ').length;
const richerList = (a, b) => (textSize(parseList(b)) > textSize(parseList(a)) ? b : a);
const unionList = (a, b) => JSON.stringify(dedupe([...parseList(a), ...parseList(b)]));
const merge = (a, b) => {
  const out = { ...a, ...b };
  out.id = a.id || b.id;
  out.source_db_ids = [...new Set([...(a.source_db_ids || []), ...(b.source_db_ids || [])])];
  out.strand = canonicalStrand(a.strand || b.strand);
  out.sub_strand = clean(a.sub_strand || b.sub_strand);
  for (const field of ['outcomes', 'experiences', 'inquiry', 'resources', 'assessment', 'competencies', 'standards']) {
    out[field] = richerList(a[field], b[field]);
  }
  out.inclusive = String(b.inclusive || '').length > String(a.inclusive || '').length
    ? b.inclusive
    : a.inclusive;
  out.source_url = b.source_url || a.source_url || '';
  out.source_title = b.source_title || a.source_title || '';
  out.suggested_lessons = Number(b.suggested_lessons || a.suggested_lessons || 0) || null;
  out.version_label = 'full-db-2024';
  out.version_date = b.version_date || a.version_date || '2024';
  out.last_checked_at = b.last_checked_at || a.last_checked_at || '';
  return out;
};

const merged = new Map();
for (const r of current) {
  const key = keyOf(r);
  const previous = merged.get(key);
  merged.set(key, previous ? merge(previous, r) : { ...r, strand: canonicalStrand(r.strand) });
}
for (const r of dbRecords) {
  const key = keyOf(r);
  const previous = merged.get(key);
  merged.set(key, previous ? merge(previous, r) : r);
}

/* Confirmed table headers and appendix continuations were deleted from SQLite.
 * Drop their stale copies from the previous JSON bundle as well, otherwise
 * the seed would keep offering the header as a selectable sub-strand. */
const repairsFile = path.join(ROOT, 'curriculum-source', 'gap-repairs.json');
const removedIds = new Set(
  (fs.existsSync(repairsFile) ? JSON.parse(fs.readFileSync(repairsFile, 'utf8')).removed || [] : [])
    .map((row) => Number(row.id)),
);
if (removedIds.size) {
  for (const [key, record] of merged) {
    const sourceIds = (record.source_db_ids || []).map(Number);
    if (sourceIds.length && sourceIds.every((id) => removedIds.has(id))) merged.delete(key);
  }
}

/* Drop stale header-shaped bundle rows and empty mirrors that duplicate a
 * richer database row. Headers such as "Strand", "Ndogo", "Bora" and a
 * generic "Listening and Speaking" must never be offered as sub-strands. */
const allCurrent = [...merged.values()];
for (const [key, record] of merged) {
  const subKey = normKey(record.sub_strand);
  const strandKey = normKey(record.strand);
  if (['strand', 'ndogo', 'bora'].includes(subKey)) { merged.delete(key); continue; }
  if (subKey === 'ngeli ya u' && (record.source_db_ids || []).includes(2339)) {
    merged.delete(key);
    continue;
  }
  const empty = !parseList(record.experiences).length;
  if (!empty || (record.source_db_ids || []).length) continue;
  const mirror = allCurrent.find((other) => other !== record
    && norm(other.grade) === norm(record.grade)
    && norm(other.subject_name) === norm(record.subject_name)
    && normKey(other.strand) === strandKey
    && normKey(other.sub_strand) === subKey
    && parseList(other.experiences).length);
  if (mirror) merged.delete(key);
}

/* Some curriculum designs repeat the same sub-strand with a longer heading
 * ("Mass" and "Mass Measuring mass", "Shapes" and "Shapes Rectangles…").
 * Join those pairs so the picker shows one complete row, not two competing
 * versions with different gaps. */
const duplicateKey = new Map();
for (const r of [...merged.values()]) {
  const gradeKey = norm(r.grade);
  const subjectKey = String(r.subject_id || '').toLowerCase();
  const strandKey = normKey(r.strand);
  const subKey = normKey(r.sub_strand);
  if (!subKey) continue;
  let partner = null;
  for (const candidate of merged.values()) {
    if (candidate === r) continue;
    if (norm(candidate.grade) !== gradeKey) continue;
    if (String(candidate.subject_id || '').toLowerCase() !== subjectKey) continue;
    if (normKey(candidate.strand) !== strandKey) continue;
    const candidateSub = normKey(candidate.sub_strand);
    if (!candidateSub || candidateSub === subKey) continue;
    if (!candidateSub.startsWith(`${subKey} `) && !subKey.startsWith(`${candidateSub} `)) continue;
    const outcomesA = new Set(parseList(r.outcomes).map(normKey));
    const overlap = parseList(candidate.outcomes).filter((o) => outcomesA.has(normKey(o))).length;
    const sameInquiry = parseList(r.inquiry).some((q) => parseList(candidate.inquiry).map(normKey).includes(normKey(q)));
    if (overlap >= 2 || (overlap >= 1 && sameInquiry)) { partner = candidate; break; }
  }
  if (!partner) continue;
  const short = String(r.sub_strand).length <= String(partner.sub_strand).length ? r : partner;
  const long = short === r ? partner : r;
  const joined = merge(short, long);
  joined.sub_strand = short.sub_strand;
  joined.source_db_ids = [...new Set([...(short.source_db_ids || []), ...(long.source_db_ids || [])])];
  joined.suggested_lessons = Math.max(Number(short.suggested_lessons) || 0, Number(long.suggested_lessons) || 0) || null;
  const shortKey = keyOf(short);
  const longKey = keyOf(long);
  merged.set(shortKey, joined);
  if (longKey !== shortKey) merged.delete(longKey);
  duplicateKey.set(shortKey, longKey);
}

/* Generic skeleton rows ("Weather", "Drawing", "Ufahamu") often sit beside
 * the fuller official heading ("Weather and the Sky", "Drawing Lines…",
 * "Kusoma kwa Ufahamu") in the same strand. Keep the fuller row and drop the
 * empty duplicate so a teacher cannot pick a blank scheme row. */
const allMerged = [...merged.values()];
const isEmptyRow = (r) => !parseList(r.outcomes).length && !parseList(r.experiences).length && !parseList(r.inquiry).length;
const richRows = allMerged.filter((r) => !isEmptyRow(r));
const removeKeys = new Set();
for (const emptyRow of allMerged.filter(isEmptyRow)) {
  const gradeKey = norm(emptyRow.grade);
  const subjectKey = String(emptyRow.subject_id || '').toLowerCase();
  const strandKey = normKey(emptyRow.strand);
  const subKey = normKey(emptyRow.sub_strand);
  let best = null;
  let bestDiff = 999;
  for (const candidate of richRows) {
    if (norm(candidate.grade) !== gradeKey) continue;
    if (String(candidate.subject_id || '').toLowerCase() !== subjectKey) continue;
    if (normKey(candidate.strand) !== strandKey) continue;
    const candidateSub = normKey(candidate.sub_strand);
    if (!candidateSub || candidateSub === subKey) continue;
    const isPrefix = candidateSub.startsWith(`${subKey} `) || subKey.startsWith(`${candidateSub} `);
    if (!isPrefix) continue;
    const diff = Math.abs(candidateSub.split(' ').length - subKey.split(' ').length);
    if (diff <= 3 && diff < bestDiff) { best = candidate; bestDiff = diff; }
  }
  if (best) removeKeys.add(keyOf(emptyRow));
}
for (const key of removeKeys) merged.delete(key);

const stopWords = new Set(['the', 'and', 'with', 'from', 'that', 'this', 'their', 'they', 'for', 'into', 'using', 'use', 'are', 'should', 'learner', 'learners', 'able']);
const compactSemantic = (list) => {
  const kept = [];
  for (const item of list) {
    const words = new Set(normKey(item).split(' ').filter((w) => w.length > 2 && !stopWords.has(w)));
    let duplicate = false;
    for (let i = 0; i < kept.length; i++) {
      const other = new Set(normKey(kept[i]).split(' ').filter((w) => w.length > 2 && !stopWords.has(w)));
      const smaller = Math.min(words.size, other.size);
      if (!smaller) continue;
      let overlap = 0;
      for (const w of words) if (other.has(w)) overlap += 1;
      if (overlap / smaller >= 0.65) {
        if (item.length > kept[i].length) kept[i] = item;
        duplicate = true;
        break;
      }
    }
    if (!duplicate) kept.push(item);
  }
  return kept;
};
for (const r of merged.values()) {
  if ((r.source_db_ids || []).length < 2) continue;
  for (const field of ['outcomes', 'experiences', 'inquiry', 'resources', 'assessment']) {
    const list = parseList(r[field]);
    if (list.length > 1) r[field] = JSON.stringify(compactSemantic(list));
  }
}

/* A curriculum row with no outcomes and no experiences can never build a
 * scheme lesson. The legacy rationalised bundle contributed hollow rows that
 * shadowed the complete database records; never write those placeholders back
 * into the seed. */
const buildable = [...merged.values()].filter((r) =>
  parseList(r.outcomes).length > 0 && parseList(r.experiences).length > 0,
);
const droppedHollow = merged.size - buildable.length;

const result = buildable.sort((a, b) => {
  const ga = String(a.grade || '').localeCompare(String(b.grade || ''), undefined, { numeric: true });
  if (ga) return ga;
  const sa = String(a.subject_id || '').localeCompare(String(b.subject_id || ''));
  if (sa) return sa;
  const ta = String(a.strand || '').localeCompare(String(b.strand || ''));
  if (ta) return ta;
  return String(a.sub_strand || '').localeCompare(String(b.sub_strand || ''));
});

const empty = result.filter((r) => !parseList(r.outcomes).length && !parseList(r.experiences).length && !parseList(r.inquiry).length);
const withOutcomes = result.filter((r) => parseList(r.outcomes).length).length;

fs.mkdirSync(path.dirname(BACKUP), { recursive: true });
if (!fs.existsSync(BACKUP)) fs.copyFileSync(SOURCE, BACKUP);
fs.writeFileSync(SOURCE, JSON.stringify(result, null, 2));

console.log(`Wrote ${result.length} records to ${SOURCE}`);
console.log(`  with outcomes: ${withOutcomes}`);
console.log(`  still empty (outcomes/experiences/inquiry): ${empty.length}`);
console.log(`  dropped hollow placeholders: ${droppedHollow}`);
console.log(`  backup: ${BACKUP}`);
