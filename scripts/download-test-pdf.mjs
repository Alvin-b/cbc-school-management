import { writeFileSync, mkdirSync } from 'node:fs';

const id = '1Yp7jzCNlpyqTD8OtLsIIZ8jTVKfBZZMw';
const url = `https://drive.google.com/uc?export=download&id=${id}`;
const res = await fetch(url);
console.log('status', res.status, 'type', res.headers.get('content-type'));
const buf = Buffer.from(await res.arrayBuffer());
console.log('bytes', buf.length);
mkdirSync('kicd-pdfs', { recursive: true });
writeFileSync('kicd-pdfs/test.pdf', buf);
console.log('saved');