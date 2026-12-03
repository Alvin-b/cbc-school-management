const html = await fetch('https://kicd.ac.ke/cbc-materials/curriculum-designs/grade-four-designs/').then(r => r.text());
console.log('length', html.length);
for (const needle of ['Mathematics', 'English', '.pdf', 'onclick', 'Download', 'subject']) {
  console.log('\n===', needle, '===');
  let i = -1, count = 0;
  while ((i = html.indexOf(needle, i + 1)) >= 0 && count < 3) {
    console.log(html.slice(Math.max(0, i - 300), i + 500).replace(/\s+/g, ' '));
    count++;
  }
}