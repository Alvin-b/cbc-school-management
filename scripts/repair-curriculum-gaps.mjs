/**
 * Apply curriculum-source/gap-repairs.json to the curriculum SQLite database.
 *
 * - Confirmed headers / appendix continuations are removed.
 * - Recovered experiences replace the heading-only raw text.
 * - Missing outcomes and corrected headings/pages are updated where traced.
 *
 * A timestamped backup is written next to the database before any change.
 * Run: node scripts/repair-curriculum-gaps.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const DB = process.env.CURRICULUM_DB
  || 'C:/Users/NEXTGEN/Desktop/curriculum-data-integration/data/curriculum.db';
const FILE = path.join(process.cwd(), 'curriculum-source', 'gap-repairs.json');
const payload = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const q = (value) => `'${String(value).replace(/'/g, "''")}'`;

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const backup = `${DB}.before-gap-repair-${stamp}`;
fs.copyFileSync(DB, backup);
console.log(`Backup: ${backup}`);

const sql = ['PRAGMA foreign_keys = OFF;', 'BEGIN IMMEDIATE;'];

/* Blank strand rows in the CRE Grade 1-3 documents are map rows of the
 * "Creation" strand whose name was lost during extraction. Point them at the
 * real Creation strand for the same document. */
sql.push('UPDATE sub_strands SET strand_id = 33 WHERE id IN (114, 115);');
sql.push('UPDATE sub_strands SET strand_id = 56 WHERE id = 198;');
sql.push('UPDATE sub_strands SET strand_id = 63 WHERE id IN (222, 223, 224, 226);');

for (const row of payload.removed) {
  sql.push(`DELETE FROM learning_experiences WHERE sub_strand_id = ${row.id};`);
  sql.push(`DELETE FROM outcomes WHERE sub_strand_id = ${row.id};`);
  sql.push(`DELETE FROM inquiry_questions WHERE sub_strand_id = ${row.id};`);
  sql.push(`DELETE FROM sub_strands WHERE id = ${row.id};`);
}

for (const row of payload.repairs) {
  const pages = Array.isArray(row.pages) ? row.pages : null;
  const fields = [];
  if (row.sub_strand) fields.push(`name = ${q(row.sub_strand)}`);
  if (pages) fields.push(`page_start = ${Number(pages[0])}`, `page_end = ${Number(pages[1])}`);
  if (row.strand) {
    fields.push(`strand_id = (SELECT id FROM strands WHERE name = ${q(row.strand)} AND grade_id = (SELECT grade_id FROM sub_strands WHERE id = ${row.id}) LIMIT 1)`);
  }
  fields.push(`experiences_raw = ${q(row.experiences.join('\n'))}`);
  if (Array.isArray(row.outcomes) && row.outcomes.length) {
    fields.push(`outcomes_raw = ${q(row.outcomes.join('\n'))}`);
  }
  sql.push(`UPDATE sub_strands SET ${fields.join(', ')} WHERE id = ${row.id};`);

  sql.push(`DELETE FROM learning_experiences WHERE sub_strand_id = ${row.id};`);
  row.experiences.forEach((text, index) => {
    sql.push(`INSERT INTO learning_experiences (sub_strand_id, seq, text) VALUES (${row.id}, ${index + 1}, ${q(text)});`);
  });

  if (Array.isArray(row.outcomes) && row.outcomes.length) {
    sql.push(`DELETE FROM outcomes WHERE sub_strand_id = ${row.id};`);
    row.outcomes.forEach((text, index) => {
      sql.push(`INSERT INTO outcomes (sub_strand_id, seq, text) VALUES (${row.id}, ${index + 1}, ${q(text)});`);
    });
  }
}

sql.push('COMMIT;');
execFileSync('sqlite3', [DB], { input: sql.join('\n'), maxBuffer: 32 * 1024 * 1024 });

const countSql = `
  SELECT
    (SELECT COUNT(*) FROM sub_strands WHERE id IN (${payload.repairs.map((r) => r.id).join(',')})) AS repaired_rows,
    (SELECT COUNT(*) FROM learning_experiences WHERE sub_strand_id IN (${payload.repairs.map((r) => r.id).join(',')})) AS experience_rows,
    (SELECT COUNT(*) FROM sub_strands WHERE id IN (${payload.removed.map((r) => r.id).join(',')})) AS removed_rows_left;
`;
const parsed = JSON.parse(execFileSync('sqlite3', ['-json', DB, countSql], { encoding: 'utf8' }).trim() || '{}');
const result = Array.isArray(parsed) ? parsed[0] : parsed;
console.log('After repair:', result);
if (Number(result.repaired_rows) !== payload.repairs.length) throw new Error('Not every repaired row exists');
if (Number(result.removed_rows_left) !== 0) throw new Error('A removed row still exists');
if (Number(result.experience_rows) !== payload.repairs.reduce((sum, row) => sum + row.experiences.length, 0)) {
  throw new Error('Learning-experience row count does not match the repair manifest');
}
console.log(`Applied ${payload.repairs.length} repairs and ${payload.removed.length} removals.`);
