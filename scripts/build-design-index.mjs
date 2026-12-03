import * as cheerio from 'cheerio';
import { writeFileSync } from 'node:fs';

const html = await fetch('https://arena.co.ke/curriculum-designs').then(r => r.text());
const $ = cheerio.load(html);
const seen = new Set();
const items = [];
$('a').each((_, a) => {
  const href = $(a).attr('href') || '';
  const m = href.match(/drive\.google\.com\/uc\?export=download&id=([\w-]+)/);
  if (!m) return;
  const id = m[1];
  if (seen.has(id)) return;
  seen.add(id);
  const parentText = $(a).parent().text().replace(/\s+/g, ' ').trim();
  const gradeMatch = parentText.match(/GRADE\s*(ONE|TWO|THREE|FOUR|FIVE|SIX|SEVEN|EIGHT|NINE|TEN|ELEVEN|TWELVE|\d+)/i);
  let grade = gradeMatch ? gradeMatch[1] : '';
  const words = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5, SIX: 6, SEVEN: 7, EIGHT: 8, NINE: 9, TEN: 10, ELEVEN: 11, TWELVE: 12 };
  if (words[grade.toUpperCase()]) grade = `Grade ${words[grade.toUpperCase()]}`;
  else if (/^\d+$/.test(grade)) grade = `Grade ${grade}`;
  let subject = parentText.replace(/Download/gi, '').replace(/GRADE\s*(ONE|TWO|THREE|FOUR|FIVE|SIX|SEVEN|EIGHT|NINE|TEN|ELEVEN|TWELVE|\d+)/gi, '').replace(/\s+/g, ' ').trim();
  subject = subject.replace(/\b(CURRICULUM DESIGN|DESIGN)\b/gi, '').replace(/\s+/g, ' ').trim();
  items.push({
    grade,
    subject,
    fileId: id,
    downloadUrl: `https://drive.google.com/uc?export=download&id=${id}`,
    previewUrl: `https://drive.google.com/file/d/${id}/preview`,
    parentText,
  });
});
writeFileSync('public/kicd-design-index.json', JSON.stringify({ generated_at: new Date().toISOString(), source: 'https://kicd.ac.ke/cbc-materials/curriculum-designs/regular-curriculum-designs/', mirror: 'https://arena.co.ke/curriculum-designs', items }, null, 2));
console.log('items', items.length);
for (const it of items) console.log(it.grade, '|', it.subject, '|', it.fileId);