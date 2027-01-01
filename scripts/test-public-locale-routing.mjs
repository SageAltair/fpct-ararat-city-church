import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = path => readFileSync(path, "utf8");
const route = read("src/app/[locale]/[[...slug]]/page.tsx");
for (const page of ["home", "about", "ministries", "resources", "visit", "contact"]) {
  assert.ok(route.includes(page === "home" ? 'path === ""' : 'path === "' + page + '"'), "localized route supports " + page);
}
assert.ok(route.includes('path === "church-life") redirect'));
assert.ok(route.includes('locale !== "sw" && locale !== "en"'));
assert.ok(route.includes('path === "login"') && route.includes('path === "register"'));
assert.ok(route.includes('slug[0] === "reset-password"'));
const chrome = read("src/app/components/PublicSiteChrome.tsx");
for (const path of ["/", "/about", "/ministries", "/resources", "/visit", "/contact"]) assert.ok(chrome.includes('href:"' + path + '"'));
assert.ok(!chrome.includes("ministries#stories-and-teaching"));
assert.ok(chrome.includes('localStorage.setItem("fpct.locale"'));
assert.ok(chrome.includes('document.documentElement.lang=language'));
const login = read("src/app/login/page.tsx");
const register = read("src/app/register/page.tsx");
assert.ok(login.includes('localeHref("/register")'));
assert.ok(register.includes('localeHref("/login")'));
const content = read("src/app/PublicPageContent.tsx");
assert.ok(content.includes("publicationTypeLabel(item.content_type,language)"));
assert.ok(content.includes('localizedPath("/resources")'));
assert.ok(!content.includes("ChurchLifeSection"));
const legacy = read("src/app/church-life/page.tsx");
assert.ok(legacy.includes('redirect("/resources")'));
console.log("PASS public locale routes, six-destination navigation, legacy redirects, and canonical resource links");
