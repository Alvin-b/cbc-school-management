import { writeFile } from 'node:fs/promises';

const base = 'https://kicd.ac.ke/cbc-materials/curriculum-designs/regular-curriculum-designs/';
const html = await fetch(base).then(r => r.text());
const aRegex = /<a\s+[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
const links = [];
let m;
while ((m = aRegex.exec(html)) !== null) {
  const text = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  if (text) links.push({ href: m[1], text });
}
await writeFile('kicd-links.json', JSON.stringify(links, null, 2));
console.log('links', links.length);
for (const l of links) console.log(l.text, '=>', l.href);