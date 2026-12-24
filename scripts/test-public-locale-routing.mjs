import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const routePath = "src/app/[locale]/[[...slug]]/page.tsx";
assert.ok(existsSync(routePath), "localized catch-all route exists");
const route = readFileSync(routePath, "utf8");
for (const page of ["home", "about", "ministries", "church-life", "resources"]) {
  if (page === "home") assert.match(route, /path === ""/);
  else assert.ok(route.includes(`path === "${page}"`), `route supports ${page}`);
}
assert.match(route, /locale !== "sw" && locale !== "en"/);
assert.match(route, /path === "login"/);
assert.match(route, /path === "register"/);
assert.match(route, /slug\[0\] === "reset-password"/);
const chrome = readFileSync("src/app/components/PublicSiteChrome.tsx", "utf8");
assert.ok(chrome.includes("routeMatch=pathname.match(/^\\/(sw|en)"), "locale prefix is parsed from the URL");
assert.match(chrome, /localStorage\.setItem\("fpct\.locale"/);
assert.match(chrome, /fpct-locale=\$\{next\}/);
assert.match(chrome, /router\.push\(`\/\$\{next\}/);
const login = readFileSync("src/app/login/page.tsx", "utf8");
const register = readFileSync("src/app/register/page.tsx", "utf8");
assert.match(login, /localeHref\("\/register"\)/);
assert.match(register, /localeHref\("\/login"\)/);
const content = readFileSync("src/app/PublicPageContent.tsx", "utf8");
assert.match(content, /localizedPath\(item\.href\)/);
assert.match(content, /localeMatch=pathname\.match/);
console.log("PASS public locale route contract");
