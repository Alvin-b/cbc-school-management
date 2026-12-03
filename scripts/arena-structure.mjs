import * as cheerio from 'cheerio';

const html = await fetch('https://arena.co.ke/curriculum-designs').then(r => r.text());
const $ = cheerio.load(html);
console.log('length', html.length);
// Print headings and the first few following links
$('h1,h2,h3,h4,h5').each((i, h) => {
  const text = $(h).text().replace(/\s+/g, ' ').trim();
  if (!text) return;
  const links = [];
  $(h).nextUntil('h1,h2,h3,h4,h5').find('a').each((_, a) => {
    const href = $(a).attr('href') || '';
    const t = $(a).text().replace(/\s+/g, ' ').trim();
    if (/drive\.google\.com|\.pdf/i.test(href)) links.push({ t, href });
  });
  if (links.length) {
    console.log('\n##', text);
    for (const l of links.slice(0, 20)) console.log('  ', l.t, '=>', l.href);
  }
});