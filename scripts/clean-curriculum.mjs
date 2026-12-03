import { readFileSync, writeFileSync, renameSync } from 'node:fs';

const file = 'public/cbc-curriculum.json';
const j = JSON.parse(readFileSync(file, 'utf8'));
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const titleCase = (s) => String(s || '')
  .toLowerCase()
  .replace(/\b[a-z]/g, (c) => c.toUpperCase())
  .replace(/\bAnd\b/g, 'and')
  .replace(/\bTheir\b/g, 'their');

const noiseStr = /^(strand|strands|sub|sub strands|s no strand|s\/ no strand|suggested number of lessons|mea|data|1|strand \d+|sub strand \d+)$/i;
const noiseSub = /(by the end|the learner|should be able|guided to|question\(s\)|specific learning|suggested learning|key inquiry)/i;
const noiseWord = /^(word|functional|creative|intensive|extensive|a\) oral|tests)$/i;
const trailingStop = /\b(and|the|of|a|an|in|to|for|with|by|on|from|or|as|at)$|[•]$/i;

const mathStrands = new Set(['numbers', 'measurement', 'geometry', 'data handling']);
const envStrands = new Set(['living things and their environment', 'matter', 'force and energy', 'earth and space']);

const seen = new Set();
const kept = [];
let dropped = 0;

for (const r of j.records) {
  let strand = String(r.strand || '').trim();
  let sub = String(r.sub_strand || '').replace(/[,;:]+$/, '').trim();
  if (!strand || !sub) { dropped++; continue; }

  if (/^[A-Z][A-Z0-9 &,'’()\/-]+$/.test(strand)) strand = titleCase(strand);
  strand = strand.replace(/\bTheir\b/g, 'their').replace(/\bAnd\b/g, 'and');

  if (noiseStr.test(strand)) { dropped++; continue; }
  if (noiseSub.test(sub) || noiseWord.test(sub)) { dropped++; continue; }
  if (trailingStop.test(sub)) { dropped++; continue; }
  if (/[a-z][A-Z]/.test(sub)) { dropped++; continue; }
  if (/[’']s$/.test(sub) || /[’']$/.test(sub)) { dropped++; continue; }
  if (sub.includes('•')) { dropped++; continue; }
  if (sub.length > 60 || sub.split(/\s+/).length > 9) { dropped++; continue; }

  const gradeNum = Number(String(r.grade).match(/\d+/)?.[0] || 0);
  if (r.subject_id === 'math_p' && gradeNum >= 4 && gradeNum <= 6 && !mathStrands.has(norm(strand))) { dropped++; continue; }
  if (r.subject_id === 'env_p' && gradeNum >= 4 && gradeNum <= 6 && !envStrands.has(norm(strand))) { dropped++; continue; }

  const key = `${r.grade}|${r.subject_id}|${norm(strand)}|${norm(sub)}`;
  const looseKey = `${r.grade}|${r.subject_id}|${norm(sub)}`;
  if (seen.has(key) || seen.has(looseKey)) { dropped++; continue; }
  seen.add(key);
  seen.add(looseKey);
  kept.push({ ...r, strand, sub_strand: sub });
}

// Drop truncated math labels that are just the first word of a longer sub-strand
// in the same strand (e.g. "Linear" when "Linear Equations" exists).
const mathGroups = new Map();
for (const r of kept) {
  if (r.subject_id !== 'math_p' && r.subject_id !== 'math') continue;
  const k = `${r.grade}|${r.subject_id}|${norm(r.strand)}`;
  if (!mathGroups.has(k)) mathGroups.set(k, []);
  mathGroups.get(k).push(r);
}
const final = kept.filter((r) => {
  if (r.subject_id !== 'math_p' && r.subject_id !== 'math') return true;
  const k = `${r.grade}|${r.subject_id}|${norm(r.strand)}`;
  const group = mathGroups.get(k) || [];
  const own = r.sub_strand.toLowerCase();
  return !group.some((o) => o !== r && o.sub_strand.length > own.length + 2 && o.sub_strand.toLowerCase().startsWith(own));
});

const coverage = {};
for (const r of final) {
  const k = `${r.grade}|${r.subject_id}`;
  coverage[k] = (coverage[k] || 0) + 1;
}

const out = {
  ...j,
  meta: {
    ...j.meta,
    generated_at: new Date().toISOString(),
    record_count: final.length,
    coverage,
    clean_note: 'Normalised shouted table headings, removed duplicate and wrapped table-cell artefacts, dropped truncated math labels, and kept only valid primary strands for Grade 4-6 Mathematics and Environmental/Science.',
  },
  records: final,
};

const tmp = file + '.tmp';
writeFileSync(tmp, JSON.stringify(out, null, 2));
renameSync(tmp, file);
console.log(`kept ${final.length}, dropped ${dropped}`);