import { readFileSync, writeFileSync } from 'node:fs';

const full = JSON.parse(readFileSync('public/cbc-curriculum-full.json', 'utf8'));
const extra = JSON.parse(readFileSync('public/cbc-curriculum-freeexams.json', 'utf8'));
const existingPath = process.env.EXISTING_PATH || 'public/cbc-curriculum.json';
const existing = JSON.parse(readFileSync(existingPath, 'utf8'));
const existingRecords = existing.records || existing;

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const keyOf = (r) => `${r.grade}|${r.subject_id}|${norm(r.strand)}|${norm(r.sub_strand)}`;

const map = new Map();
for (const r of existingRecords) map.set(keyOf(r), r);

let added = 0;
let merged = 0;
for (const r of [...full.records, ...extra.records]) {
  const key = keyOf(r);
  if (map.has(key)) {
    const prev = map.get(key);
    const next = { ...prev, ...r };
    for (const f of ['outcomes', 'experiences', 'competencies', 'standards', 'inquiry', 'resources']) {
      if ((!next[f] || next[f] === '[]') && prev[f] && prev[f] !== '[]') next[f] = prev[f];
    }
    if (!next.inclusive && prev.inclusive) next.inclusive = prev.inclusive;
    if ((next.suggested_lessons == null || next.suggested_lessons === 0) && prev.suggested_lessons) next.suggested_lessons = prev.suggested_lessons;
    map.set(key, next);
    merged++;
  } else {
    map.set(key, r);
    added++;
  }
}

const records = [...map.values()];
const byGradeSubject = {};
for (const r of records) {
  const k = `${r.grade}|${r.subject_id}`;
  byGradeSubject[k] = (byGradeSubject[k] || 0) + 1;
}

const out = {
  meta: {
    generated_at: new Date().toISOString(),
    source: 'https://kicd.ac.ke/cbc-materials/curriculum-designs/regular-curriculum-designs/',
    mirror: 'https://arena.co.ke/curriculum-designs',
    version: 'rationalised-2024',
    record_count: records.length,
    extracted_record_count: full.records.length + extra.records.length,
    retained_record_count: existingRecords.length,
    added_from_extraction: added,
    merged_with_existing: merged,
    coverage: byGradeSubject,
    note: 'Strand and sub-strand rows extracted from KICD rationalised 2024 curriculum design PDFs (summary tables, or full-text tables where no summary page exists), merged with the previously curated rows. Every row is provenance-tagged. Where a design PDF is image-only or could not be downloaded, the previously verified curated rows are retained rather than invented.',
  },
  records,
};

writeFileSync('public/cbc-curriculum.json', JSON.stringify(out, null, 2));
console.log(`wrote ${records.length} records (added ${added}, merged ${merged})`);
console.log('coverage:');
for (const [k, v] of Object.entries(byGradeSubject).sort()) console.log(k, v);