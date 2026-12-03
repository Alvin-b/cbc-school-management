import * as cheerio from 'cheerio';
const html = await fetch('https://arena.co.ke/curriculum-designs').then(r => r.text());
const $ = cheerio.load(html);
let count = 0;
$('a').each((_, a) => {
  const href = $(a).attr('href') || '';
  if (!/drive\.google\.com\/uc\?export=download/.test(href)) return;
  if (count >= 8) return;
  const text = $(a).text().trim();
  // Walk up to the parent block and print its text
  let p = $(a).parent();
  for (let i = 0; i < 4 && p.length; i++) {
    const t = p.text().replace(/\s+/g, ' ').trim();
    if (t.length > 10) {
      console.log('\n--- link', count, 'text', text, 'href', href.slice(0, 80));
      console.log('parent', i, t.slice(0, 400));
      break;
    }
    p = p.parent();
  }
  count++;
});