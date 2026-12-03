import { readFileSync, writeFileSync, renameSync } from 'node:fs';

const base = JSON.parse(readFileSync('public/cbc-curriculum.json', 'utf8'));
const bundle = JSON.parse(readFileSync('public/cbc-curriculum-bundle.json', 'utf8'));
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const keyOf = (r) => `${r.grade}|${r.subject_id}|${norm(r.strand)}|${norm(r.sub_strand)}`;

const map = new Map();
for (const r of base.records || base) map.set(keyOf(r), r);

let added = 0;
let merged = 0;
for (const r of bundle.records) {
  const key = keyOf(r);
  if (!map.has(key)) {
    map.set(key, r);
    added++;
    continue;
  }
  const prev = map.get(key);
  const next = { ...prev, ...r };
  const mergeArr = (a, b) => {
    const out = [];
    for (const s of [...JSON.parse(a || '[]'), ...JSON.parse(b || '[]')]) if (!out.includes(s)) out.push(s);
    return JSON.stringify(out);
  };
  for (const f of ['outcomes', 'experiences', 'competencies', 'standards', 'inquiry']) {
    next[f] = mergeArr(prev[f], r[f]);
  }
  if (!next.inclusive && prev.inclusive) next.inclusive = prev.inclusive;
  if (next.suggested_lessons == null && prev.suggested_lessons != null) next.suggested_lessons = prev.suggested_lessons;
  map.set(key, next);
  merged++;
}

const records = [...map.values()];
const coverage = {};
for (const r of records) {
  const k = `${r.grade}|${r.subject_id}`;
  coverage[k] = (coverage[k] || 0) + 1;
}

const out = {
  meta: {
    ...base.meta,
    generated_at: new Date().toISOString(),
    record_count: records.length,
    bundle_record_count: bundle.records.length,
    bundle_added: added,
    bundle_merged: merged,
    coverage,
    note: 'Strands and sub-strands from the supplied curriculum-data-integration snapshot (KICD design mirror) merged with the earlier extracted rows. Rich fields include specific learning outcomes, suggested learning experiences, key inquiry questions, competencies and PCIs. Exact-text fidelity of the mirror is not certified; source references are retained.',
  },
  records,
};

const tmp = 'public/cbc-curriculum.json.tmp';
writeFileSync(tmp, JSON.stringify(out, null, 2));
renameSync(tmp, 'public/cbc-curriculum.json');
console.log(`wrote ${records.length} (added ${added}, merged ${merged})`);