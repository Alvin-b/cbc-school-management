import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

const buf = readFileSync(process.argv[2] || 'kicd-pdfs/test.pdf');
const s = buf.toString('latin1');
const out = [];
let pos = 0;
while (true) {
  const start = s.indexOf('stream', pos);
  if (start < 0) break;
  const after = start + 6;
  const end = s.indexOf('endstream', after);
  if (end < 0) break;
  let dataStart = after;
  if (s[dataStart] === '\r') dataStart++;
  if (s[dataStart] === '\n') dataStart++;
  const dict = s.slice(Math.max(0, start - 500), start);
  const raw = buf.subarray(dataStart, end);
  let text = '';
  if (/FlateDecode/.test(dict)) {
    try { text = inflateSync(raw).toString('latin1'); } catch { text = ''; }
  }
  if (text) out.push(text);
  pos = end + 9;
}
const content = out.join('\n');
function unescapePdf(str) {
  return str.replace(/\\([nrtbf()\\])/g, (_, c) => ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', '(': '(', ')': ')', '\\': '\\' }[c] || c));
}
const pieces = [];
const re = /\((?:\\.|[^\\()])*\)|<[0-9A-Fa-f\s]+>/g;
let m;
while ((m = re.exec(content)) !== null) {
  let t = m[0];
  if (t.startsWith('(')) t = unescapePdf(t.slice(1, -1));
  else {
    const hex = t.slice(1, -1).replace(/\s+/g, '');
    let decoded = '';
    for (let i = 0; i < hex.length; i += 2) {
      const code = parseInt(hex.slice(i, i + 2), 16);
      if (code >= 32 && code < 127) decoded += String.fromCharCode(code);
    }
    t = decoded;
  }
  t = t.replace(/[^\x20-\x7e\n\r\t]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) continue;
  // Skip obvious binary / font name noise
  if (t.length > 0 && /[A-Za-z]/.test(t) && !/^[A-Z]{1,3}\d*$/.test(t)) pieces.push(t);
}
const text = pieces.join(' ').replace(/\s+/g, ' ');
import { writeFileSync } from 'node:fs';
writeFileSync('kicd-pdfs/clean.txt', text);
const flex = /S[^A-Za-z]*U[^A-Za-z]*M[^A-Za-z]*M[^A-Za-z]*A[^A-Za-z]*R[^A-Za-z]*Y/i;
const hit = text.match(flex);
console.log('text length', text.length, 'summary hit', hit ? hit.index : -1);
if (hit) {
  console.log(text.slice(Math.max(0, hit.index - 300), hit.index + 4000));
}
