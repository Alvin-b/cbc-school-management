import * as cheerio from 'cheerio';

const url = process.argv[2];
const html = await fetch(url).then(r => r.text());
const $ = cheerio.load(html);
console.log('URL', url, 'length', html.length);
console.log('title', $('title').text().trim());
console.log('\n-- headings + following iframe --');
$('h1,h2,h3,h4').each((i, h) => {
  const text = $(h).text().replace(/\s+/g, ' ').trim();
  if (!text) return;
  const next = $(h).nextAll('p,div').first().find('iframe').attr('src') || $(h).next('iframe').attr('src') || '';
  if (next || /grade|subject|english|math|kiswahili|creative|environment/i.test(text)) {
    console.log(text, '=>', next);
  }
});
console.log('\n-- iframes --');
$('iframe').each((i, f) => {
  const src = $(f).attr('src') || '';
  const prev = $(f).prevAll('h1,h2,h3,h4').first().text().replace(/\s+/g, ' ').trim();
  console.log(prev, '=>', src);
});