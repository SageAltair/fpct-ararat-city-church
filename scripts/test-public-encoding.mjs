import fs from 'node:fs';
import path from 'node:path';
const appRoot = path.join(process.cwd(), 'src/app');
const excludedDirectories = new Set(['admin', 'api', 'member']);
const sourceExtensions = new Set(['.ts', '.tsx', '.js', '.jsx']);
const badDot = String.fromCharCode(0xc2, 0xb7);
const badCopy = String.fromCharCode(0xc2, 0xa9);
const replacement = String.fromCharCode(0xfffd);
const corrupted = [];
function scan(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const filePath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (!excludedDirectories.has(entry.name)) scan(filePath);
      continue;
    }
    if (!sourceExtensions.has(path.extname(entry.name))) continue;
    const source = fs.readFileSync(filePath, 'utf8');
    if (source.includes(badDot) || source.includes(badCopy) || source.includes(replacement)) {
      corrupted.push(path.relative(process.cwd(), filePath));
    }
  }
}
scan(appRoot);
if (corrupted.length) {
  console.error('FAIL: encoding corruption markers found in public-facing source: ' + corrupted.join(', '));
  process.exit(1);
}
const chromePath = path.join(appRoot, 'components/PublicSiteChrome.tsx');
const chrome = fs.readFileSync(chromePath, 'utf8');
const required = ['CHURCH ' + String.fromCharCode(0xb7) + ' FPCT', String.fromCharCode(0xa9) + ' {new Date().getFullYear()}', 'WAFIKIE ' + String.fromCharCode(0xb7) + ' WABADILISHE ' + String.fromCharCode(0xb7) + ' WAWEZESHE'];
const missing = required.filter(fragment => !chrome.includes(fragment));
if (missing.length) {
  console.error('FAIL: expected corrected public text missing: ' + missing.join(', '));
  process.exit(1);
}
console.log('PASS: public-facing source scan found no known UTF-8 mojibake markers; corrected branding/footer text is present.');
