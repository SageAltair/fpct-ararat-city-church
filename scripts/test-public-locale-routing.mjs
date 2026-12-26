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
assert.match(chrome, /document\.documentElement\.lang=language/);
assert.match(chrome, /new CustomEvent\("fpct-language-change",\{detail:language\}\)/, "saved/default locale propagates to page content");
const visitor = readFileSync("src/app/components/PublicVisitorPage.tsx", "utf8");
assert.match(visitor, /useState<Language>\(routeLanguage\)/);
assert.match(visitor, /window\.addEventListener\("fpct-language-change", change\)/, "visitor/contact pages follow saved locale changes");
assert.match(content, /TUMEJENGWA KATIKA KRISTO/);
assert.match(content, /MAISHA YA IMANI NA KUSUDI/);
assert.match(content, /TAFAKARI · KUA/);
assert.match(chrome, /Ukurasa wa mwanzo wa FPCT Ararat City Church/);
assert.match(chrome, /church\.church_name\+\(language===\"sw\"\?\" nembo\":\" logo\"\)/);
assert.match(chrome, /language===\"sw\"\?\"Nembo ya FPCT\":\"FPCT logo\"/);
assert.match(content, /Jumuiya ya FPCT Ararat City Church/);
console.log("PASS public locale route contract");
