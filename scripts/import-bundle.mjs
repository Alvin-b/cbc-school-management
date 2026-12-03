import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

const SRC = 'C:/Users/NEXTGEN/Desktop/curriculum-data-integration/public-data';

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function subjectId(grade, subject) {
  const s = subject.toLowerCase();
  const primary = grade >= 1 && grade <= 6;
  if (primary) {
    if (/english/.test(s)) return 'eng_p';
    if (/kiswahili/.test(s)) return 'kis_p';
    if (/math/.test(s)) return 'math_p';
    if (/environmental/.test(s)) return 'env_p';
    if (/science and technology/.test(s)) return 'env_p';
    if (/religious education/.test(s)) return 'rel_p';
    if (/creative/.test(s)) return 'crt_p';
    if (/indigenous/.test(s)) return 'indig_p';
    if (/agriculture/.test(s)) return 'agri';
    if (/social studies/.test(s)) return 'sost';
    if (/arabic/.test(s)) return 'arabic';
    if (/french/.test(s)) return 'french';
    if (/mandarin|chinese/.test(s)) return 'chinese';
    return s.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  }
  if (/english/.test(s)) return 'eng';
  if (/kiswahili/.test(s)) return 'kis';
  if (/math/.test(s)) return 'math';
  if (/integrated science/.test(s)) return 'isci';
  if (/social studies/.test(s)) return 'sost';
  if (/agriculture/.test(s)) return 'agri';
  if (/pre.?technical/.test(s)) return 'ptech';
  if (/creative/.test(s)) return 'arts';
  if (/religious education/.test(s)) return 'reled';
  if (/indigenous/.test(s)) return 'indig';
  if (/french/.test(s)) return 'french';
  if (/mandarin|chinese/.test(s)) return 'chinese';
  if (/arabic/.test(s)) return 'arabic';
  return s.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

const levelFor = (grade) => grade <= 3 ? 'Lower Primary' : grade <= 6 ? 'Upper Primary' : 'Junior School';
const arr = (v) => JSON.stringify(Array.isArray(v) ? v.filter((x) => x != null && String(x).trim()).map(String) : []);

const files = readdirSync(SRC).filter((f) => f.endsWith('.json') && f !== 'manifest.json');
const map = new Map();
let bundles = 0;
let skipped = 0;

for (const file of files) {
  const j = JSON.parse(readFileSync(`${SRC}/${file}`, 'utf8'));
  const grade = Number(j.grade);
  if (!(grade >= 1 && grade <= 9)) { skipped++; continue; }
  const sid = subjectId(grade, j.subject);
  bundles++;

  for (const strand of j.strands || []) {
    const strandName = String(strand.name || '').replace(/^\d+(\.\d+)*\s*/, '').trim();
    if (!strandName) continue;
    for (const sub of strand.sub_strands || []) {
      const subName = String(sub.name || '').replace(/^\d+(\.\d+)*\s*/, '').trim();
      if (!subName) continue;
      const notes = sub.notes || {};
      const competencies = (notes.core_competencies || []).map((c) => `${c.name}: ${c.detail}`.trim());
      const links = (notes.links || []).map((c) => `${c.name}: ${c.detail}`.trim());
      const inclusive = [...(notes.notes || []), ...(notes.values || []).map((v) => `${v.name}: ${v.detail}`)].join(' ').trim();

      const key = `${j.grade_name}|${sid}|${norm(strandName)}|${norm(subName)}`;
      const rec = {
        id: `bundle_${grade}_${sid}_${norm(strandName).replace(/\s+/g, '_')}_${norm(subName).replace(/\s+/g, '_')}`,
        category: 'regular',
        level: levelFor(grade),
        grade: j.grade_name,
        subject_id: sid,
        subject_name: j.subject,
        strand: strandName,
        sub_strand: subName,
        outcomes: arr((sub.outcomes || []).map((o) => o.text || o)),
        experiences: arr(sub.learning_experiences),
        competencies: arr(competencies),
        standards: arr(links),
        inquiry: arr(sub.key_inquiry_questions),
        resources: '[]',
        inclusive,
        suggested_lessons: typeof sub.lessons === 'number' ? sub.lessons : null,
        origin: 'kicd',
        status: 'active',
        source_url: j.source_url || '',
        source_title: `KICD ${j.subject} ${j.grade_name} Curriculum Design (TeachersUpdates snapshot)`,
        version_label: 'kicd-teachersupdates-2026',
        version_date: '2024',
        last_checked_at: new Date().toISOString().slice(0, 10),
        verified: 'mirror',
      };

      if (map.has(key)) {
        const prev = map.get(key);
        const mergeArr = (a, b) => {
          const out = [];
          for (const s of [...JSON.parse(a || '[]'), ...JSON.parse(b || '[]')]) if (!out.includes(s)) out.push(s);
          return JSON.stringify(out);
        };
        prev.outcomes = mergeArr(prev.outcomes, rec.outcomes);
        prev.experiences = mergeArr(prev.experiences, rec.experiences);
        prev.competencies = mergeArr(prev.competencies, rec.competencies);
        prev.standards = mergeArr(prev.standards, rec.standards);
        prev.inquiry = mergeArr(prev.inquiry, rec.inquiry);
        if (!prev.inclusive && rec.inclusive) prev.inclusive = rec.inclusive;
        if (prev.suggested_lessons == null && rec.suggested_lessons != null) prev.suggested_lessons = rec.suggested_lessons;
      } else {
        map.set(key, rec);
      }
    }
  }
}

const records = [...map.values()];
const coverage = {};
for (const r of records) {
  const k = `${r.grade}|${r.subject_id}`;
  coverage[k] = (coverage[k] || 0) + 1;
}

writeFileSync('public/cbc-curriculum-bundle.json', JSON.stringify({
  meta: {
    generated_at: new Date().toISOString(),
    source: 'https://teachersupdates.co.ke/resources/curriculum-designs',
    snapshot: 'curriculum-data-integration/public-data',
    note: 'Rich grade-subject bundles (strands, sub-strands, outcomes, experiences, inquiry, competencies, PCIs) from the supplied integration snapshot. Origin is a KICD design mirror; exact-text fidelity has not been certified. Primary source is used by default.',
    bundle_files: bundles,
    skipped_files: skipped,
    record_count: records.length,
    coverage,
  },
  records,
}, null, 2));
console.log(`bundles=${bundles} skipped=${skipped} records=${records.length}`);