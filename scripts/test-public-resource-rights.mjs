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
const publicPage = fs.readFileSync(path.join(root, 'src/app/PublicPageContent.tsx'), 'utf8');
assert.ok(!publicPage.includes('churchResourceCatalog'), 'public Resources page must not render the withdrawn static catalogue');
assert.ok(!publicPage.includes('/Resources/'), 'public Resources page must not generate legacy static file links');
const mediaRepository = fs.readFileSync(path.join(root, 'src/modules/media/infrastructure/repository.ts'), 'utf8');
assert.match(mediaRepository, /export async function listPublicLibraryMedia\s*\(/, 'public library must use its dedicated safe query');
assert.match(mediaRepository, /NOT EXISTS\s*\([\s\S]*settings\.logo_url=media\.file_url OR settings\.favicon_url=media\.file_url/, 'church identity media must be excluded from the downloadable resource library');
const publicMediaRoute = fs.readFileSync(path.join(root, 'src/app/api/public/media/route.ts'), 'utf8');
assert.match(publicMediaRoute, /listPublicLibraryMedia\(\)/, 'public media endpoint must use the brand-excluding query');
assert.doesNotMatch(publicMediaRoute, /listMedia\(true\)/, 'public media endpoint must not expose every public media asset as a resource');
assert.ok(fs.existsSync(path.join(root, 'public/assets/brand/fpct-logo.jpg')), 'the church logo must remain available as a public brand asset');
console.log(`PUBLIC_RESOURCE_RIGHTS_PASS: ${names.length} quarantined items unavailable; legacy static catalogue removed; brand identity assets excluded from public library`);
