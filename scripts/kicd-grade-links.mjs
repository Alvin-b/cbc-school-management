import * as cheerio from 'cheerio';

const url = process.argv[2] || 'https://kicd.ac.ke/cbc-materials/curriculum-designs/grade-four-designs/';
const html = await fetch(url).then(r => r.text());
const $ = cheerio.load(html);

// Print all links with their text, inside the main content if we can find it.
const links = [];
$('a').each((_, a) => {
  const href = $(a).attr('href') || '';
  const text = $(a).text().replace(/\s+/g, ' ').trim();
  if (href && (href.endsWith('.pdf') || /download/i.test(text) || /design/i.test(text))) {
    links.push({ text, href });
  }
});
console.log('URL', url);
console.log('links', links.length);
for (const l of links) console.log(l.text, '=>', l.href);

// Print table text to see structure
console.log('\n--- tables ---');
$('table').each((i, t) => {
  console.log('table', i, $(t).text().replace(/\s+/g, ' ').slice(0, 500));
});