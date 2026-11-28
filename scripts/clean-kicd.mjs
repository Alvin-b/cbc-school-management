#!/usr/bin/env node
/**
 * Normalise the KICD curriculum library.
 *
 * The imported designs carry extraction noise:
 *   - leading numbering: "1Listening and Speaking", "3. 2 Guided writing"
 *   - line-wrap splits:  "Stran d", "Kuzungum za", "Christia n Values"
 *   - casing / spacing:  "Grammar In Use" / "Grammar in Use", "Pre -Technical"
 *   - strand fragments:  "Stran d", "Christ", "The" holding real sub-strands
 *   - the same sub-strand imported twice under two spellings of one strand
 *
 * The scheme builder groups by those strings, so the noise shows up as
 * duplicate strands and duplicate lessons. This script rewrites the labels and
 * removes duplicate rows, keeping the most complete record in each group. It
 * never writes invented curriculum text.
 *
 *   node scripts/clean-kicd.mjs --report
 *   node scripts/clean-kicd.mjs --apply
 *   node scripts/clean-kicd.mjs --apply --db .wrangler/state/v3/d1/<file>.sqlite
 *
 * For a deployed database you cannot export first, emit statements keyed on the
 * label values rather than row ids -- the file then fits any tenant's copy:
 *   node scripts/clean-kicd.mjs --db .wrangler/kicd-pre-clean.sqlite --portable
 *   npx wrangler d1 execute <db> --remote --file clean-kicd-portable.sql
 *
 * Or, when you can export the live rows, keep the id-keyed statements:
 *   npx wrangler d1 export elimutrack --remote --output prod.sql
 *   sqlite3 prod.sqlite < prod.sql
 *   node scripts/clean-kicd.mjs --db prod.sqlite --sql
 *
 * The script is idempotent: a second run reports no changes.
 */
import { readdirSync, existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const root = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const apply = args.includes('--apply');
const portableOnly = args.includes('--portable');
const sqlOnly = args.includes('--sql') || portableOnly;
const explicitDb = (() => {
  const i = args.indexOf('--db');
  return i >= 0 ? args[i + 1] : null;
})();

function localDbFile() {
  if (explicitDb) return path.resolve(root, explicitDb);
  const dir = path.join(root, '.wrangler/state/v3/d1/miniflare-D1DatabaseObject');
  if (!existsSync(dir)) return null;
  const file = readdirSync(dir).find((f) => f.endsWith('.sqlite'));
  return file ? path.join(dir, file) : null;
}

/* ---------------------------------------------------------------- labels */

/* A leading curriculum code: "1", "1.", "3. ", "..4.1 ", "a 13.1.1 ",
 * "2 .1.1 ". Only stripped when readable text follows, so names such as
 * "3-D Objects" keep their meaning. */
const CODE = /^(?:[a-z]\s+)?(?:\.{0,3}\s*\d+(?:\s*[.\s]\s*\d+)*)\s*[.)]?\s*/i;

const tidy = (value) =>
  String(value ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const stripCode = (value) => {
  let out = tidy(value);
  for (let i = 0; i < 3; i += 1) {
    const next = out.replace(CODE, '');
    if (!next || next === out || /^[-–—]/.test(next)) break;
    out = tidy(next);
  }
  return out;
};

/* "Pre -Technical" -> "Pre-Technical", "Bible Story;" -> "Bible Story". */
const repairSpacing = (value) =>
  tidy(value)
    .replace(/\s+-\s*/g, '-')
    .replace(/\s*-\s+/g, '- ')
    .replace(/\s+([,;:])/g, '$1')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')');

/* Words that must never be glued onto the previous word. */
const SHORT_WORDS = new Set([
  'a', 'an', 'i', 'of', 'in', 'to', 'is', 'it', 'or', 'on', 'at', 'by', 'be',
  'as', 'no', 'so', 'up', 'we', 'he', 'me', 'my', 'do', 'go', 'if', 'us', 'am',
]);

/* PDF line wraps leave tiny trailing fragments: "Stran d", "Kuzungum za". */
const joinSplitWords = (value) => {
  const out = [];
  for (const token of value.split(' ')) {
    const previous = out[out.length - 1];
    const glueable =
      previous &&
      token.length <= 2 &&
      /^[a-z]+$/.test(token) &&
      previous.length >= 5 &&
      /[a-z]$/i.test(previous) &&
      !SHORT_WORDS.has(token);
    if (glueable) out[out.length - 1] = previous + token;
    else out.push(token);
  }
  return out.join(' ');
};

/* Some PDFs render a whole word letter-by-letter doubled: "SSttrraanndd",
 * "JJoosseepphh". Only words whose every letter is doubled are collapsed, so
 * legitimate words such as "committee" are left alone. */
const collapseDoubled = (value) =>
  value.replace(/[A-Za-z]{6,}/g, (word) => {
    if (word.length % 2 !== 0) return word;
    for (let i = 0; i < word.length; i += 2) {
      if (word[i].toLowerCase() !== word[i + 1].toLowerCase()) return word;
    }
    return [...word].filter((_, i) => i % 2 === 0).join('');
  });

/* Headings that arrived in capitals are title-cased; short acronyms such as
 * "CRE" are left alone. */
const CONNECTORS = new Set(['and', 'of', 'in', 'the', 'a', 'an', 'to', 'for']);
const ACRONYMS = new Set(['cre', 'ire', 'hre', 'kicd', 'cbc', 'sne', 'ict', 'stem']);

/* Only words that are wholly capitals are touched, so "S.A.W." and normal
 * headings pass through unchanged. */
const titleCase = (value) =>
  value
    .split(' ')
    .map((word) => {
      if (!/^[A-Za-z]+$/.test(word) || word !== word.toUpperCase()) return word;
      const lower = word.toLowerCase();
      if (CONNECTORS.has(lower)) return lower;
      if (ACRONYMS.has(lower)) return word;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');

const cleanLabel = (value) => {
  const out = joinSplitWords(collapseDoubled(repairSpacing(stripCode(value))));
  const base = out || collapseDoubled(tidy(value));
  return titleCase(base);
};

/* Identity used for grouping: case, punctuation and spacing insensitive. */
const labelKey = (value) =>
  cleanLabel(value)
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const words = (value) => labelKey(value).split(' ').filter(Boolean);

const STOPWORDS = new Set(['in', 'use', 'the', 'and', 'of', 'na', 'ya', 'for', 'a', 'an']);
const CORE = (value) => words(value).filter((w) => !STOPWORDS.has(w)).join(' ');

/* --------------------------------------------------------- strand repair */

/* Fragments that survived as "strands" while the real heading was lost. */
const STRAND_FRAGMENT = /^(stran\s*d|strand|trand|sub\s*strand|the|christ)$/i;
const HEADER_JUNK = /^(sub[\s-]*strand|strand|trand)$/i;
/* "Stran d", "Sub- Strand": the same headings with a line-wrap space.
 * "SSuubb--SSttrraanndd": the same heading with every letter doubled, which
 * only shows once the label has been cleaned. */
const compact = (value) => tidy(value).replace(/\s+/g, '');
const headerish = (value) =>
  HEADER_JUNK.test(compact(value)) || HEADER_JUNK.test(compact(cleanLabel(value)));

/* The column captions of a design's table, which arrive as a "row" of their own
 * wherever the header repeats mid-page. Such a row has no curriculum in it. */
const CAPTIONS = [
  'specific learning outcomes', 'specific learning outcome',
  'suggested learning experiences', 'suggested learning experience',
  'suggested learning experiences customise to the focus of the grade',
  'suggested key inquiry questions', 'suggested key inquiry question',
  'key inquiry questions', 'key inquiry question', 'key inquiry',
  'core competencies', 'core competence', 'competencies to be developed',
  'essential values', 'values and competences developed',
  'suggested resources', 'suggested assessment', 'suggested assessment methods',
  'main essences of the strand', 'essences of the strand',
  'community service learning', 'links to other subjects',
  'integration of pertinent and contemporary issues',
  'general learning outcomes', 'rationale for the design',
  'the learner is guided to',
  'by the end of the sub strand the learner should be able to',
  'by the end of the strand the learner should be able to',
  'outcomes', 'experiences', 'strand', 'sub strand', 'assessment', 'resources',
].sort((a, b) => b.length - a.length);

const CONTENT_KEYS = ['outcomes', 'experiences', 'competencies', 'standards', 'inquiry', 'resources', 'inclusive', 'assessment'];

const captionLetters = (value) =>
  collapseDoubled(String(value ?? ''))
    .replace(/([^A-Za-z0-9])\1+/g, '$1') // "((ss))" from doubled "(s)"
    .replace(/\(s\)/gi, 's')
    .toLowerCase()
    .replace(/[^a-z]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/* Nothing but captions (or nothing at all) in every content column. */
function captionOnly(row) {
  let rest = CONTENT_KEYS.map((key) => captionLetters(row[key])).join(' ');
  if (!rest.trim()) return true;
  for (const caption of CAPTIONS) rest = rest.split(caption).join(' ');
  /* A stray plural "s" is all a doubled "(s)" leaves behind. */
  return rest.replace(/[^a-z]/g, '').replace(/s+$/, '').length === 0;
}

const captionHeading = (value) => CAPTIONS.includes(labelKey(value));

/* Creatives across grades 1-6 arrive with the strand heading in capitals. */
const ALL_CAPS = /^[^a-z]*$/;

function displayScore(label, frequency) {
  let score = frequency * 10;
  if (ALL_CAPS.test(label)) score -= 6;          // prefer "Performing and Displaying"
  else if (label === label.toLowerCase()) score -= 2; // over "performing and displaying"
  if (/^[A-Z]/.test(label)) score += 1;
  return score;
}

/* Choose one spelling per (grade, subject, strand key) and merge strand
 * spellings that differ only by a stopword: "Grammar" -> "Grammar in Use",
 * "Listening Speaking" -> "Listening and Speaking". */
function resolveStrands(rows) {
  const groups = new Map(); // grade|subject|strandKey -> { labels: Map<label,count>, rows }
  for (const row of rows) {
    const gk = `${row.tenant_id}|${row.grade}|${row.subject_id}`;
    if (!groups.has(gk)) groups.set(gk, new Map());
    const byStrand = groups.get(gk);
    const sk = labelKey(row.strand);
    if (!byStrand.has(sk)) byStrand.set(sk, new Map());
    const labels = byStrand.get(sk);
    const label = cleanLabel(row.strand);
    labels.set(label, (labels.get(label) || 0) + 1);
  }

  const chosen = new Map(); // grade|subject|strandKey -> label
  for (const [gk, byStrand] of groups) {
    for (const [sk, labels] of byStrand) {
      let best = null;
      for (const [label, count] of labels) {
        const score = displayScore(label, count);
        if (!best || score > best.score) best = { label, score };
      }
      chosen.set(`${gk}|${sk}`, best.label);
    }

    /* A fragment such as "Christ" or "Strand" is never a strand name: it is
     * repaired per row (repairFragmentStrand) or left for the corrupt check,
     * so it must neither absorb a real strand nor be absorbed by one -- the
     * near-duplicate rule would otherwise fold "Christ" into "Christian
     * values" before the repair ever sees it. */
    const keys = [...byStrand.keys()];
    const targets = new Map();
    for (const short of keys) {
      if (STRAND_FRAGMENT.test(short)) continue;
      const shortWords = words(short);
      for (const long of keys) {
        if (long === short) continue;
        if (STRAND_FRAGMENT.test(long)) continue;
        const longWords = words(long);
        const contains = shortWords.every((w) => longWords.includes(w));
        if (!contains) continue;
        const extra = longWords.filter((w) => !shortWords.includes(w));
        if (!extra.length || !extra.every((w) => STOPWORDS.has(w))) continue;
        const shortCount = [...byStrand.get(short).values()].reduce((a, b) => a + b, 0);
        const longCount = [...byStrand.get(long).values()].reduce((a, b) => a + b, 0);
        /* "Grammar" (1) folds into "Grammar in Use" (13); equal counts keep the
         * fuller name only when the short one is a single word. */
        if (shortCount < longCount || (shortCount === longCount && shortWords.length === 1)) {
          targets.set(short, long);
        }
      }
    }
    /* A one-off spelling that is a fragment of a strand the design really
     * uses: "Listening" (1 row) inside "Listening and Speaking" (14), or
     * "Intensive Reading" (1 row) carved out of "Reading" (24). */
    const counts = new Map(
      [...byStrand].map(([key, labels]) => [key, [...labels.values()].reduce((a, b) => a + b, 0)]),
    );
    for (const short of keys) {
      if ((counts.get(short) || 0) > 1 || targets.has(short)) continue;
      if (STRAND_FRAGMENT.test(short)) continue;
      const shortWords = words(short);
      const target = keys.find((long) => {
        if (long === short) return false;
        if (STRAND_FRAGMENT.test(long)) return false;
        if ((counts.get(long) || 0) < 2) return false;
        const longWords = words(long);
        const subset = shortWords.every((w) => longWords.includes(w));
        const containsPhrase = ` ${short} `.includes(` ${long} `);
        return subset || containsPhrase;
      });
      if (target) targets.set(short, target);
    }

    /* Near-duplicate headings from two passes over the same page:
     * "Performing and Display" / "Performing and Displaying",
     * "Creating and Executing" / "Creating and Execution",
     * "Community Service Learning" / "... Project". Compare the first six
     * letters of each significant word. */
    const core = (key) => words(key)
      .filter((w) => !STOPWORDS.has(w))
      .map((w) => w.slice(0, 6))
      .sort();
    for (const short of keys) {
      if (targets.has(short) || STRAND_FRAGMENT.test(short)) continue;
      const shortCore = core(short);
      if (!shortCore.length) continue;
      const shortCount = counts.get(short) || 0;
      const candidate = keys.find((long) => {
        if (long === short || targets.has(long) || STRAND_FRAGMENT.test(long)) return false;
        const longCore = core(long);
        const equal = shortCore.length === longCore.length
          && shortCore.every((w, i) => w === longCore[i]);
        /* An exact stem match only folds the rarer spelling into the commoner
         * one; a longer heading absorbs the shorter one. */
        if (equal) return (counts.get(long) || 0) > shortCount;
        const subset = shortCore.every((w) => longCore.includes(w));
        return subset && longCore.filter((w) => !shortCore.includes(w)).length <= 1;
      });
      if (candidate) targets.set(short, candidate);
    }

    for (const [short, long] of targets) {
      const shortKey = `${gk}|${short}`;
      const longKey = `${gk}|${long}`;
      chosen.set(shortKey, chosen.get(longKey));
    }
  }
  return chosen;
}

/* ---------------------------------------------------------------- report */

const dbFile = localDbFile();
if (!dbFile) {
  console.error('No local D1 database found. Pass --db <path.sqlite>.');
  process.exit(1);
}
const db = new DatabaseSync(dbFile);

const rows = db
  .prepare(
    `SELECT id, tenant_id, grade, subject_id, strand, sub_strand,
            outcomes, experiences, competencies, standards, inquiry, resources,
            inclusive, status
       FROM kicd_designs
      ORDER BY id`,
  )
  .all();

const strandNames = resolveStrands(rows);

const contentScore = (r) =>
  ['outcomes', 'experiences', 'competencies', 'standards', 'inquiry', 'resources', 'inclusive']
    .reduce((n, key) => n + String(r[key] || '').length, 0);

/* Bible / church content lands under fragment headings in the primary CRE
 * designs; give it the heading the rest of the design uses. */
function repairFragmentStrand(row, label) {
  if (!STRAND_FRAGMENT.test(label)) return label;
  const sub = labelKey(row.sub_strand);
  if (/bible|word of god|jesus|christ|balaam|samson|donkey|lion|prophet|baptist/.test(sub)) {
    return labelKey(label) === 'christ' && /birth of jesus|jesus/.test(sub) ? 'The Life of Jesus Christ' : 'The Holy Bible';
  }
  if (/prayer|church/.test(sub)) return 'The Church';
  if (/sadachaar/.test(sub)) return 'Sadachaar';
  return label;
}

/* Keep the spelling the rest of the design uses after a fragment repair. */
const adoptStrandSpelling = (gradeKey, label) =>
  strandNames.get(`${gradeKey}|${labelKey(label)}`) || label;

/* A few pages came out of the PDF with every character interleaved
 * ("B2ib.0le", "JJoosseepphh iinntteerrpprreettss"). Where a mangled heading still
 * shares its significant words with a sound strand of the same design, the row
 * is filed under that strand; otherwise it is disabled rather than offered to
 * teachers, because the text cannot be recovered without inventing content. */
const CORRUPT = (label) => {
  const text = tidy(label);
  /* A whole learning outcome pasted in as the sub-strand name is not a name;
   * long hyphenated topic lists are. */
  if (text.length > 160 && /learner|by the end|sub[\s-]?strand|competenc|\b[a-e]\)/i.test(text)) return true;
  for (const word of text.split(' ')) {
    if (word.length < 4) continue;
    /* lowercase either side, so abbreviations such as S.A.W. do not match */
    if (/[a-z]\.[a-z]/.test(word)) return true;
    if (/[a-z]\d[a-z]/i.test(word)) return true;
    if (/[a-z][A-Z][a-z][A-Z]/.test(word)) return true;
    /* "LStifrea": a capital run inside an otherwise mixed-case word. */
    if (word !== word.toUpperCase() && /[A-Z]{2}[a-z]/.test(word)) return true;
    if ((word.match(/([a-zA-Z])\1/g) || []).length >= 4) return true;
  }
  return false;
};

const longWords = (value) => labelKey(value).split(' ').filter((w) => w.length >= 4);

/* "LStifrea nodf Jesus Christ" -> "The Life of Jesus Christ": the same design's
 * sound strand that shares the most significant words. */
function closestStrand(gradeKey, label) {
  const own = new Set(longWords(label));
  let best = null;
  for (const [key, candidate] of strandNames) {
    if (!key.startsWith(`${gradeKey}|`)) continue;
    if (CORRUPT(candidate) || candidate === label) continue;
    const shared = longWords(candidate).filter((w) => own.has(w)).length;
    if (shared >= 2 && (!best || shared > best.shared)) best = { candidate, shared };
  }
  return best ? best.candidate : null;
}

const plan = [];
const deletes = new Set();
const junkIds = new Set();
const resolved = []; // every row's cleaned labels, including the duplicates later dropped
const seen = new Map();
let relabelled = 0;
let duplicates = 0;
let junk = 0;
const garbled = [];
let garbledCount = 0;

const originalById = new Map(rows.map((r) => [r.id, r]));

for (const row of rows) {
  /* Rows whose strand and sub-strand are both a table header carry no
   * curriculum content at all. */
  if (headerish(row.strand) && headerish(row.sub_strand)) {
    deletes.add(row.id);
    junkIds.add(row.id);
    junk += 1;
    continue;
  }
  /* The same header row once its strand has been repaired: no curriculum
   * content at all, just the table's own captions. Judged on the content
   * rather than its length, because a caption printed letter-by-letter (or
   * with every letter doubled) is longer than a real lesson's opening line. */
  if ((headerish(row.sub_strand) || captionHeading(row.sub_strand)) && captionOnly(row)) {
    deletes.add(row.id);
    junkIds.add(row.id);
    junk += 1;
    continue;
  }
  const gk = `${row.tenant_id}|${row.grade}|${row.subject_id}`;
  const strandKey = labelKey(row.strand);
  let strand = strandNames.get(`${gk}|${strandKey}`) || cleanLabel(row.strand);
  strand = adoptStrandSpelling(gk, repairFragmentStrand(row, strand));
  if (CORRUPT(strand)) {
    const replacement = closestStrand(gk, strand);
    if (replacement) strand = replacement;
  }
  /* A fragment whose sub-strand was also junk ("Stran d" › "Christ"). */
  if (STRAND_FRAGMENT.test(strand) && labelKey(strand) === labelKey(row.sub_strand)) {
    deletes.add(row.id);
    junkIds.add(row.id);
    junk += 1;
    continue;
  }
  const subStrand = cleanLabel(row.sub_strand);
  resolved.push({ row, strand, subStrand });
  if (strand !== row.strand || subStrand !== row.sub_strand) relabelled += 1;

  const key = [row.tenant_id, row.grade, row.subject_id, labelKey(strand), labelKey(subStrand)].join('|');
  const previous = seen.get(key);
  if (!previous) {
    seen.set(key, { ...row, strand, subStrand });
    continue;
  }
  duplicates += 1;
  if (contentScore(row) > contentScore(previous)) {
    deletes.add(previous.id);
    seen.set(key, { ...row, strand, subStrand });
  } else {
    deletes.add(row.id);
  }
}

/* Second pass: the same sub-strand imported twice under two strand spellings
 * with identical outcomes is one curriculum entry. */
const bySub = new Map();
for (const row of seen.values()) {
  const key = [row.tenant_id, row.grade, row.subject_id, labelKey(row.subStrand)].join('|');
  if (!bySub.has(key)) bySub.set(key, []);
  bySub.get(key).push(row);
}
const contentKey = (r) => `${labelKey(r.outcomes)}||${labelKey(r.experiences)}`;
for (const list of bySub.values()) {
  if (list.length < 2) continue;
  const byContent = new Map();
  for (const row of list) {
    const ck = contentKey(row);
    if (!ck.replace(/\|/g, '')) continue;
    if (!byContent.has(ck)) byContent.set(ck, []);
    byContent.get(ck).push(row);
  }
  for (const same of byContent.values()) {
    if (same.length < 2) continue;
    same.sort((a, b) => contentScore(b) - contentScore(a));
    const [winner, ...losers] = same;
    for (const loser of losers) {
      deletes.add(loser.id);
      seen.delete([loser.tenant_id, loser.grade, loser.subject_id, labelKey(loser.strand), labelKey(loser.subStrand)].join('|'));
      duplicates += 1;
    }
    void winner;
  }
}

for (const row of seen.values()) {
  const original = originalById.get(row.id);
  if (!original) continue;
  if (row.strand !== original.strand || row.subStrand !== original.sub_strand) {
    plan.push({ action: 'relabel', id: row.id, strand: row.strand, subStrand: row.subStrand });
  }
}
for (const id of deletes) plan.push({ action: 'delete', id });

const disable = [];
for (const row of seen.values()) {
  if ((CORRUPT(row.strand) || CORRUPT(row.subStrand)) && row.status !== 'disabled') {
    disable.push(row.id);
    garbledCount += 1;
    if (garbled.length < 10) garbled.push(`${row.grade} ${row.subject_id}: ${row.strand} › ${row.subStrand.slice(0, 90)}`);
  }
}

const remainingStrands = new Map();
for (const row of seen.values()) {
  const key = `${row.grade}|${row.subject_id}|${labelKey(row.strand)}`;
  if (!remainingStrands.has(key)) remainingStrands.set(key, new Set());
  remainingStrands.get(key).add(row.strand);
}
const collisions = [...remainingStrands.values()].filter((s) => s.size > 1);

console.log(`Database: ${path.relative(root, dbFile)}`);
console.log(`Rows: ${rows.length} → ${seen.size} (${deletes.size} removed)`);
console.log(`Labels rewritten: ${relabelled}`);
console.log(`Duplicate rows removed: ${duplicates}`);
console.log(`Junk header rows removed: ${junk}`);
console.log(`Strand spellings still colliding: ${collisions.length}`);
console.log(`Corrupt labels disabled: ${garbledCount}`);
for (const line of garbled) console.log(`  ${line}`);
for (const set of collisions) console.log(`  collision: ${[...set].join(' | ')}`);

/* ---------------------------------------------------------------- output */

const sqlEscape = (value) => `'${String(value).replace(/'/g, "''")}'`;
const statements = [];

if (portableOnly) {
  /* Keyed on the values themselves, so the same file cleans any tenant's copy
     of the library (a deployed database has its own row ids and tenant id).
     Each rewrite is a pure function of the labels, so one statement per
     (grade, subject, label) covers every row carrying that label -- including
     the duplicates the id-keyed run removes by id. */

  // 1. Disable corrupt rows first (old labels), then relabel, so both match.
  const disabledKeys = new Set();
  for (const id of disable) {
    const original = originalById.get(id);
    if (!original) continue;
    const key = [original.grade, original.subject_id, original.strand, original.sub_strand].join('\u0000');
    if (disabledKeys.has(key)) continue;
    disabledKeys.add(key);
    statements.push(
      `UPDATE kicd_designs SET status = 'disabled', updated_at = datetime('now')`
      + ` WHERE grade = ${sqlEscape(original.grade)} AND subject_id = ${sqlEscape(original.subject_id)}`
      + ` AND strand = ${sqlEscape(original.strand)} AND sub_strand = ${sqlEscape(original.sub_strand)};`,
    );
  }

  // 2. Rows that are only a table header, or a fragment with a junk sub-strand.
  //    Keyed on the original labels, so it runs before any relabel.
  const junkKeys = new Set();
  for (const id of junkIds) {
    const original = originalById.get(id);
    if (!original) continue;
    const key = [original.grade, original.subject_id, original.strand, original.sub_strand].join('\u0000');
    if (junkKeys.has(key)) continue;
    junkKeys.add(key);
    statements.push(
      `DELETE FROM kicd_designs`
      + ` WHERE grade = ${sqlEscape(original.grade)} AND subject_id = ${sqlEscape(original.subject_id)}`
      + ` AND strand = ${sqlEscape(original.strand)} AND sub_strand = ${sqlEscape(original.sub_strand)};`,
    );
  }

  // 3. Labels: one statement per distinct pair of original labels. Keying on the
  //    pair keeps two sub-strands that shared a broken strand apart ("Christ"
  //    holds both Bible stories and the birth of Jesus), and rewriting strand
  //    and sub-strand together means a sub-strand fix never misses rows whose
  //    strand is renamed in the same pass.
  const labelFixes = new Map();
  for (const { row, strand, subStrand } of resolved) {
    if (strand === row.strand && subStrand === row.sub_strand) continue;
    const key = [row.grade, row.subject_id, row.strand, row.sub_strand].join('\u0000');
    if (!labelFixes.has(key)) {
      labelFixes.set(key, {
        grade: row.grade,
        subject: row.subject_id,
        fromStrand: row.strand,
        fromSub: row.sub_strand,
        strand,
        subStrand,
      });
    }
  }
  for (const fix of labelFixes.values()) {
    statements.push(
      `UPDATE kicd_designs SET strand = ${sqlEscape(fix.strand)}, sub_strand = ${sqlEscape(fix.subStrand)}, updated_at = datetime('now')`
      + ` WHERE grade = ${sqlEscape(fix.grade)} AND subject_id = ${sqlEscape(fix.subject)}`
      + ` AND strand = ${sqlEscape(fix.fromStrand)} AND sub_strand = ${sqlEscape(fix.fromSub)};`,
    );
  }

  // 4b. One spelling per sub-strand: "Matamshi bora" and "Matamshi Bora" are
  //     the same lesson, but the deletes below compare exact values, so the
  //     variants have to be merged into the fullest spelling first.
  const spellings = new Map(); // grade|subject|subStrandKey -> { grade, subject, variants }
  for (const { row, subStrand } of resolved) {
    if (junkIds.has(row.id)) continue;
    const key = [row.grade, row.subject_id, labelKey(subStrand)].join('\u0000');
    if (!spellings.has(key)) {
      spellings.set(key, { grade: row.grade, subject: row.subject_id, variants: new Map() });
    }
    const group = spellings.get(key);
    if (!group.variants.has(subStrand)) group.variants.set(subStrand, { content: 0, count: 0 });
    const entry = group.variants.get(subStrand);
    entry.content += contentScore(row);
    entry.count += 1;
  }
  for (const group of spellings.values()) {
    if (group.variants.size < 2) continue;
    const [chosen] = [...group.variants]
      .sort((a, b) => b[1].content - a[1].content || b[1].count - a[1].count || (a[0] < b[0] ? -1 : 1))[0];
    for (const variant of group.variants.keys()) {
      if (variant === chosen) continue;
      statements.push(
        `UPDATE kicd_designs SET sub_strand = ${sqlEscape(chosen)}, updated_at = datetime('now')`
        + ` WHERE grade = ${sqlEscape(group.grade)} AND subject_id = ${sqlEscape(group.subject)}`
        + ` AND sub_strand = ${sqlEscape(variant)};`,
      );
    }
  }

  // 5. One design per strand + sub-strand: drop the ones with less content, then
  // break equal-content ties so a group never keeps two rows.
  statements.push(
    'DELETE FROM kicd_designs WHERE id IN (\n'
    + '  SELECT a.id FROM kicd_designs a JOIN (\n'
    + '    SELECT tenant_id, grade, subject_id, strand, sub_strand,\n'
    + '           max(length(outcomes) + length(experiences)) AS best\n'
    + '      FROM kicd_designs GROUP BY 1,2,3,4,5 HAVING count(*) > 1\n'
    + '  ) g ON g.tenant_id = a.tenant_id AND g.grade = a.grade AND g.subject_id = a.subject_id\n'
    + '     AND g.strand = a.strand AND g.sub_strand = a.sub_strand\n'
    + '  WHERE length(a.outcomes) + length(a.experiences) < g.best\n'
    + ');',
  );
  statements.push(
    'DELETE FROM kicd_designs WHERE id IN (\n'
    + '  SELECT a.id FROM kicd_designs a JOIN (\n'
    + '    SELECT tenant_id, grade, subject_id, strand, sub_strand, max(id) AS keep\n'
    + '      FROM kicd_designs GROUP BY 1,2,3,4,5 HAVING count(*) > 1\n'
    + '  ) g ON g.tenant_id = a.tenant_id AND g.grade = a.grade AND g.subject_id = a.subject_id\n'
    + '     AND g.strand = a.strand AND g.sub_strand = a.sub_strand\n'
    + '  WHERE a.id <> g.keep\n'
    + ');',
  );
  // 6. The same sub-strand imported under two strand spellings with identical
  // outcomes and experiences is one curriculum entry.
  statements.push(
    'DELETE FROM kicd_designs WHERE id IN (\n'
    + '  SELECT a.id FROM kicd_designs a JOIN (\n'
    + '    SELECT tenant_id, grade, subject_id, sub_strand, outcomes, experiences,\n'
    + '           max(length(outcomes) + length(experiences)) AS best, max(id) AS keep\n'
    + '      FROM kicd_designs\n'
    + '     WHERE length(outcomes) + length(experiences) > 0\n'
    + '     GROUP BY tenant_id, grade, subject_id, sub_strand, outcomes, experiences\n'
    + '    HAVING count(*) > 1\n'
    + '  ) g ON g.tenant_id = a.tenant_id AND g.grade = a.grade AND g.subject_id = a.subject_id\n'
    + '     AND g.sub_strand = a.sub_strand AND g.outcomes = a.outcomes AND g.experiences = a.experiences\n'
    + '  WHERE length(a.outcomes) + length(a.experiences) < g.best\n'
    + '     OR (length(a.outcomes) + length(a.experiences) = g.best AND a.id <> g.keep)\n'
    + ');',
  );
}

for (const op of plan) {
  if (portableOnly) break;
  if (op.action === 'relabel') {
    statements.push(
      `UPDATE kicd_designs SET strand = ${sqlEscape(op.strand)}, sub_strand = ${sqlEscape(op.subStrand)}, updated_at = datetime('now') WHERE id = ${sqlEscape(op.id)};`,
    );
  }
}
for (let i = 0; portableOnly ? false : i < disable.length; i += 100) {
  const chunk = disable.slice(i, i + 100).map(sqlEscape).join(',');
  statements.push(`UPDATE kicd_designs SET status = 'disabled', updated_at = datetime('now') WHERE id IN (${chunk});`);
}
const ids = [...deletes];
for (let i = 0; portableOnly ? false : i < ids.length; i += 100) {
  const chunk = ids.slice(i, i + 100).map(sqlEscape).join(',');
  statements.push(`DELETE FROM kicd_designs WHERE id IN (${chunk});`);
}

if (sqlOnly) {
  const file = path.join(root, portableOnly ? 'clean-kicd-portable.sql' : 'clean-kicd.sql');
  writeFileSync(file, `${statements.join('\n')}\n`, 'utf8');
  console.log(`\nSQL written to ${path.relative(root, file)}`);
  db.close();
  process.exit(0);
}

if (apply) {
  db.exec('BEGIN');
  try {
    for (const statement of statements) db.exec(statement);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  console.log(`\nApplied: ${plan.filter((p) => p.action === 'relabel').length} labels rewritten, ${deletes.size} rows removed.`);
} else {
  console.log('\nReport only. Re-run with --apply to write the changes.');
}
db.close();
