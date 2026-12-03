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
  const dictStart = Math.max(0, start - 400);
  const dict = s.slice(dictStart, start);
  const raw = buf.subarray(dataStart, end);
  let text = '';
  if (/FlateDecode/.test(dict)) {
    try { text = inflateSync(raw).toString('latin1'); } catch { text = ''; }
  } else if (/^[\x09\x0a\x0d\x20-\x7e]*$/.test(raw.toString('latin1').slice(0, 500))) {
    text = raw.toString('latin1');
  }
  if (text) out.push(text);
  pos = end + 9;
}
const content = out.join('\n');

// Extract text strings in ( ) and < > from content streams.
function unescapePdf(str) {
  return str.replace(/\\([nrtbf()\\])/g, (_, c) => ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', '(': '(', ')': ')', '\\': '\\' }[c] || c));
}
const pieces = [];
const re = /\((?:\\.|[^\\()])*\)|<[0-9A-Fa-f\s]+>/g;
let m;
while ((m = re.exec(content)) !== null) {
  let t = m[0];
  if (t.startsWith('(')) {
    t = unescapePdf(t.slice(1, -1));
  } else {
    // hex string
    const hex = t.slice(1, -1).replace(/\s+/g, '');
    let decoded = '';
    for (let i = 0; i < hex.length; i += 2) {
      const code = parseInt(hex.slice(i, i + 2), 16);
      if (code >= 32 && code < 127) decoded += String.fromCharCode(code);
    }
    t = decoded;
  }
  if (t.trim()) pieces.push(t);
}
console.log('streams', out.length, 'pieces', pieces.length);
console.log(pieces.join(' ').replace(/\s+/g, ' ').slice(0, 12000));