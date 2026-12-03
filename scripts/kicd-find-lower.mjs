const html = await fetch('https://kicd.ac.ke/cbc-materials/curriculum-designs/regular-curriculum-designs/').then(r => r.text());
for (const needle of ['Lower Primary', 'Pre-Primary', 'Pre-Pimary', 'Grade Four']) {
  const i = html.indexOf(needle);
  console.log('\n===', needle, 'at', i, '===');
  if (i >= 0) console.log(html.slice(Math.max(0, i - 800), i + 800));
}