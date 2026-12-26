import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [notFound, localizedNotFound, localizedRoute, error, globalError, styles] = await Promise.all([
  read("../src/app/not-found.tsx"),
  read("../src/app/[locale]/not-found.tsx"),
  read("../src/app/[locale]/[[...slug]]/page.tsx"),
  read("../src/app/error.tsx"),
  read("../src/app/global-error.tsx"),
  read("../src/app/fpct-design-overrides.css"),
]);

assert.match(notFound, /Ukurasa huu haukupatikana/);
assert.match(notFound, /href="\/sw"/);
assert.match(notFound, /aria-labelledby="fpct-state-title"/);
assert.match(localizedRoute, /notFound\(\);/);
assert.match(localizedNotFound, /useParams/);
assert.match(localizedNotFound, /params\.locale === "en"/);
assert.match(localizedNotFound, /This page could not be found/);
assert.match(localizedNotFound, /Ukurasa huu haukupatikana/);
assert.match(localizedNotFound, /isEnglish \? "\/en" : "\/sw"/);
assert.match(localizedNotFound, /Back to home/);
assert.match(localizedNotFound, /Rudi mwanzo/);
assert.match(error, /usePathname/);
assert.match(error, /reset: \(\) => void/);
assert.match(error, /onClick=\{\(\) => reset\(\)\}/);
assert.match(error, /Hitilafu imetokea/);
assert.match(error, /Something went wrong/);
assert.match(globalError, /<html lang="sw">/);
assert.match(globalError, /<body>/);
assert.match(globalError, /onClick=\{\(\) => reset\(\)\}/);
assert.doesNotMatch(error + globalError, /error\.(?:message|stack)/);
assert.match(styles, /\.fpct-state-page/);
assert.match(styles, /\.fpct-state-panel/);
assert.match(styles, /html\[data-theme="dark"\] \.fpct-state-panel/);

console.log("PASS: localized route 404 fallback, root 404, route error recovery, global error boundary and semantic theme styles.");
