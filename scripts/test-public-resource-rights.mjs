import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const root = process.cwd();
const names = [
  'Historia ya Mitume2024.pdf',
  'KANISA LINAPOPITA JANGWANI.docx',
  'Kuomba Kwa Roho - Pastor James Kalekwa.pdf',
  'MISINGI 5 YA MAOMBI.docx',
  'MTU APENDWAYE - PASTOR ADAM SAMSON.pdf',
  'MUNGU AMENITAMBULISHA - NEW 22.pdf',
  'PASTORS HEALTH-2025.pdf',
  'Self Leadership.pdf',
  'UKOMBOZI RELOADED MARCH 2022.pdf',
  'Uongozi.txt',
];
const publicDir = path.join(root, 'public', 'Resources');
for (const name of names) assert.equal(fs.existsSync(path.join(publicDir, name)), false, `${name} must not be publicly served`);
const catalog = fs.readFileSync(path.join(root, 'src/modules/content/presentation/resource-catalog.ts'), 'utf8');
for (const name of names) assert.equal(catalog.includes(name), false, `${name} must not be in public catalogue`);
assert.match(catalog, /churchResourceCatalog:\s*ChurchResource\[\]\s*=\s*\[\s*\]/, 'public catalogue must remain empty until rights approval');
const register = fs.readFileSync(path.join(root, 'docs/content/RESOURCE_RIGHTS_REGISTER.md'), 'utf8');
for (const name of names) {
  assert.ok(register.includes(`\`${name}\``), `rights register must include ${name}`);
  assert.match(register, new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+') + '[\\s\\S]{0,160}QUARANTINED'));
}
console.log(`PUBLIC_RESOURCE_RIGHTS_PASS: ${names.length} items unavailable publicly and tracked in rights register`);
