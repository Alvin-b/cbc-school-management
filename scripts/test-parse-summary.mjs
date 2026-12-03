import { readFileSync } from 'node:fs';

const text = readFileSync(process.argv[2] || 'kicd-pdfs/test-layout.txt', 'utf8');

function extractSummaryLines(text) {
  const lines = text.split(/\r?\n/);
  const starts = [];
  for (let i = 0; i < lines.length; i++) {
    if (/SUMMARY OF STRANDS/i.test(lines[i])) starts.push(i);
  }
  // Choose the summary heading that is not the table-of-contents line.
  let start = -1;
  for (const i of starts) {
    const window = lines.slice(i, i + 6).join(' ');
    if (!/\.{5,}/.test(window) && /Strand/i.test(window)) { start = i; break; }
  }
  if (start < 0 && starts.length) start = starts[starts.length - 1];
  if (start < 0) return [];
  const out = [];
  for (let i = start; i < lines.length; i++) {
    const line = lines[i];
    if (i > start && (/Specific Learning|Suggested Learning|APPENDIX/i.test(line))) break;
    out.push(line);
  }
  return out;
}

const summaryLines = extractSummaryLines(text);
console.log('summary lines', summaryLines.length);
console.log(summaryLines.slice(0, 30).join('\n'));

const strandNames = [];
for (const line of summaryLines) {
  const t = line.trim();
  if (!t) continue;
  if (/SUMMARY|^Strand$|^Sub Strand$/i.test(t)) continue;
  const parts = t.split(/\s{2,}/).map((s) => s.trim()).filter(Boolean);
  if (!parts.length) continue;
  const first = parts[0];
  // A strand is x.0 or a plain name; x.1+ is a sub-strand.
  if (!/^\d+\.[1-9]\d*/.test(first)) {
    const name = first.replace(/^\d+\.0\s*/, '').replace(/\s+/g, ' ').trim();
    if (name && !strandNames.includes(name)) strandNames.push(name);
  }
}
console.log('\nstrandNames', strandNames);

const subs = [];
for (const line of summaryLines) {
  const parts = line.trim().split(/\s{2,}/).map((s) => s.trim()).filter(Boolean);
  for (const part of parts) {
    const m = part.match(/^(\d+)\.(\d+)\s+(.+)$/);
    if (!m || m[2] === '0') continue;
    let name = m[3].replace(/\([^)]*lessons?[^)]*\)/i, '').replace(/\s+/g, ' ').trim();
    if (!name || name.length < 2) continue;
    subs.push({ prefix: m[1], sub: name });
  }
}
const byPrefix = new Map();
for (const s of subs) {
  const key = s.prefix;
  if (!byPrefix.has(key)) byPrefix.set(key, []);
  if (!byPrefix.get(key).includes(s.sub)) byPrefix.get(key).push(s.sub);
}
console.log('\nsubs by prefix');
for (const [prefix, list] of [...byPrefix.entries()].sort((a,b)=>Number(a[0])-Number(b[0]))) {
  const strand = strandNames[Number(prefix) - 1] || `Strand ${prefix}`;
  console.log(prefix, strand, '=>', list.slice(0, 20));
}