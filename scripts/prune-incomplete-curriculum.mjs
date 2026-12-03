#!/usr/bin/env node
/**
 * Remove hollow curriculum placeholders from public/cbc-curriculum.json.
 *
 * The old "rationalised-2024" bundle contributed 952 heading-only rows (no
 * outcomes, no experiences) and a handful of malformed duplicates. Those rows
 * can never produce a scheme lesson and are what the scheme builder reports as
 * "incomplete outcomes or learning experiences".
 *
 * The complete content for these grades/subjects already exists in the full
 * curriculum database and is exported as separate records. This script only
 * drops rows that have neither an outcome nor an experience; it never edits or
 * invents curriculum text.
 *
 * Usage:
 *   node scripts/prune-incomplete-curriculum.mjs [--dry-run]
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const FILE = path.join(ROOT, 'public', 'cbc-curriculum.json');
const BACKUP = path.join(ROOT, 'curriculum-source', 'cbc-curriculum-before-prune.json');
const dryRun = process.argv.includes('--dry-run');

const parseList = (value) => {
  if (Array.isArray(value)) return value.filter(Boolean);
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.filter(Boolean) : [];
    } catch {
      return [];
    }
  }
  return [];
};

const payload = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const records = Array.isArray(payload) ? payload : payload.records;
if (!Array.isArray(records)) {
  console.error('No records array found in', FILE);
  process.exit(1);
}

const complete = [];
const removed = [];
for (const record of records) {
  const outcomes = parseList(record.outcomes);
  const experiences = parseList(record.experiences);
  if (outcomes.length && experiences.length) complete.push(record);
  else removed.push({ record, outcomes: outcomes.length, experiences: experiences.length });
}

const byGroup = {};
for (const { record, outcomes, experiences } of removed) {
  const key = `${record.grade || '?'} | ${record.subject_id || '?'} | ${outcomes ? 'no experiences' : experiences ? 'no outcomes' : 'empty'}`;
  byGroup[key] = (byGroup[key] || 0) + 1;
}

console.log(`Records: ${records.length}`);
console.log(`Complete: ${complete.length}`);
console.log(`Removed: ${removed.length}`);
console.log('Removed by grade / subject / reason:');
for (const [key, count] of Object.entries(byGroup).sort()) {
  console.log(`  ${key}: ${count}`);
}

if (dryRun) {
  console.log('Dry run: no files written.');
  process.exit(0);
}

if (!fs.existsSync(BACKUP)) fs.copyFileSync(FILE, BACKUP);

const output = Array.isArray(payload) ? complete : { ...payload, records: complete };
if (Array.isArray(payload)) {
  fs.writeFileSync(FILE, JSON.stringify(complete, null, 2));
} else {
  output.generated_at = new Date().toISOString();
  fs.writeFileSync(FILE, JSON.stringify(output, null, 2));
}

const after = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const afterRecords = Array.isArray(after) ? after : after.records;
const remaining = afterRecords.filter((r) => !parseList(r.outcomes).length || !parseList(r.experiences).length);
console.log(`Wrote ${afterRecords.length} complete records to ${FILE}`);
console.log(`Remaining incomplete records: ${remaining.length}`);
console.log(`Backup: ${BACKUP}`);
if (remaining.length) process.exit(1);
