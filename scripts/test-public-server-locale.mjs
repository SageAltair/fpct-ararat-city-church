import assert from "node:assert/strict";
const baseUrl = process.env.FPCT_BASE_URL ?? "http://localhost:3000";
for (const [path, locale] of [["/sw", "sw"], ["/sw/about", "sw"], ["/en", "en"], ["/en/about", "en"]]) {
  const response = await fetch(baseUrl + path, { redirect: "manual" });
  assert.equal(response.status, 200, path + " should render directly");
  const html = await response.text();
  const match = html.match(/<html[^>]*\blang="(en|sw)"/i);
  assert.ok(match, path + " must include a server-rendered document language");
  assert.equal(match[1], locale, path + " must server-render with lang=" + locale);
  console.log("PASS " + path + ": server-rendered lang=" + match[1]);
}
