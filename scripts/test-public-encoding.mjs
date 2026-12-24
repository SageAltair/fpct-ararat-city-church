import fs from 'node:fs';
const source = fs.readFileSync('src/app/components/PublicSiteChrome.tsx', 'utf8');
const badDot = String.fromCharCode(0xc2, 0xb7);
const badCopy = String.fromCharCode(0xc2, 0xa9);
const forbidden = [badDot, badCopy, String.fromCharCode(0xfffd)];
const found = forbidden.filter(marker => source.includes(marker));
if (found.length) {
  console.error('FAIL: public chrome contains known encoding corruption markers.');
  process.exit(1);
}
const required = ['CHURCH ' + String.fromCharCode(0xb7) + ' FPCT', 'WhatsApp', String.fromCharCode(0xa9) + ' {new Date().getFullYear()}', 'WAFIKIE ' + String.fromCharCode(0xb7) + ' WABADILISHE ' + String.fromCharCode(0xb7) + ' WAWEZESHE'];
const missing = required.filter(fragment => !source.includes(fragment));
if (missing.length) {
  console.error('FAIL: expected corrected public text missing: ' + missing.join(', '));
  process.exit(1);
}
console.log('PASS: public chrome contains no known UTF-8 mojibake markers and retains corrected branding/footer text.');
