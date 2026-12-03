import { readFileSync, writeFileSync } from 'node:fs';

const raw = JSON.parse(readFileSync('public/kicd-design-index.json', 'utf8'));

const wordToNum = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5, SIX: 6, SEVEN: 7, EIGHT: 8, NINE: 9, TEN: 10, ELEVEN: 11, TWELVE: 12 };
const normaliseSubject = (s) => s
  .replace(/\([^)]*\)/g, ' ')
  .replace(/\b(New|Outdated|Revised)\b/gi, ' ')
  .replace(/^\s*\d+\s*/, '')
  .replace(/\b(Mbs|MBs|Mbs\.)\b/gi, ' ')
  .replace(/[^A-Za-z0-9&/ ]+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const subjectKey = (s) => {
  const t = s.toLowerCase();
  if (/mathemat/.test(t)) return 'math';
  if (/english/.test(t)) return 'eng';
  if (/kiswahili/.test(t)) return 'kis';
  if (/indigenous/.test(t)) return 'indig';
  if (/environment/.test(t)) return 'env';
  if (/creative arts/.test(t)) return 'arts';
  if (/creative/.test(t)) return 'crt';
  if (/agriculture/.test(t)) return 'agri';
  if (/integrated science/.test(t)) return 'isci';
  if (/science and technology/.test(t)) return 'sci_tech';
  if (/social studies/.test(t)) return 'sost';
  if (/pre-technical/.test(t)) return 'ptech';
  if (/religious|C\.R\.E|I\.R\.E|H\.R\.E|\bCRE\b|\bIRE\b|\bHRE\b/.test(s)) return 'rel';
  if (/^c[_ ]?r[_ ]?e$/i.test(s) || /^i[_ ]?r[_ ]?e$/i.test(s) || /^h[_ ]?r[_ ]?e$/i.test(s)) return 'rel';
  if (/pre.?technical/.test(t)) return 'ptech';
  if (/home science/.test(t)) return 'home';
  if (/business/.test(t)) return 'bus';
  if (/arabic/.test(t)) return 'arabic';
  if (/french/.test(t)) return 'french';
  if (/german/.test(t)) return 'german';
  if (/mandarin|chinese/.test(t)) return 'chinese';
  if (/sign language/.test(t)) return 'ksl';
  if (/music/.test(t)) return 'music';
  if (/physical|health education|PE\b/i.test(t)) return 'phe';
  return t.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
};

const seen = new Set();
const items = [];
for (const it of raw.items) {
  if (!it.grade || !it.subject) continue;
  if (/\(Outdated\)/i.test(it.parentText || '')) continue;
  const subject = normaliseSubject(it.subject);
  if (!subject) continue;
  const key = subjectKey(subject);
  const dedupe = `${it.grade}|${key}`;
  if (seen.has(dedupe)) continue;
  seen.add(dedupe);
  items.push({
    grade: it.grade,
    subject,
    subjectKey: key,
    fileId: it.fileId,
    downloadUrl: it.downloadUrl,
    previewUrl: it.previewUrl,
  });
}
items.sort((a, b) => a.grade.localeCompare(b.grade) || a.subject.localeCompare(b.subject));
writeFileSync('public/kicd-design-index-clean.json', JSON.stringify({ generated_at: new Date().toISOString(), source: 'https://kicd.ac.ke/cbc-materials/curriculum-designs/regular-curriculum-designs/', items }, null, 2));
console.log('items', items.length);
for (const it of items) console.log(it.grade, '|', it.subjectKey, '|', it.subject, '|', it.fileId);