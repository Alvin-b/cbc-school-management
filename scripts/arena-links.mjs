import * as cheerio from 'cheerio';

const url = 'https://arena.co.ke/curriculum-designs';
const html = await fetch(url).then(r => r.text());
const $ = cheerio.load(html);
const links = [];
$('a').each((_, a) => {
  const href = $(a).attr('href') || '';
  const text = $(a).text().replace(/\s+/g, ' ').trim();
  if (/\.pdf(\?|$)/i.test(href) || /download/i.test(text)) {
    links.push({ text, href });
  }
});
console.log('links', links.length);
for (const l of links.slice(0, 80)) console.log(l.text, '=>', l.href);