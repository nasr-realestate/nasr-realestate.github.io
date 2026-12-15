import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("My Desk property-search CTA resolves to the requests collection permalink", () => {
  const deskHtml = readFileSync(new URL("../../my-desk/index.html", import.meta.url), "utf8");
  const requestsHtml = readFileSync(new URL("../../requests.html", import.meta.url), "utf8");

  const permalink = requestsHtml.match(/^permalink:\s*["']?([^\s"']+)["']?\s*$/m)?.[1];
  assert.ok(permalink, "requests.html must declare its Jekyll permalink");

  const cta = deskHtml.match(/<a\b[^>]*href=["']([^"']+)["'][^>]*>\s*تبحث عن عقار؟ أرسل مواصفاتك\s*<\/a>/u);
  assert.ok(cta, "the My Desk property-search CTA must exist");

  const resolvedPath = new URL(cta[1], "https://nasr-realestate.github.io/my-desk/").pathname;
  assert.equal(resolvedPath, permalink, "the CTA must link to the published collection route, not a source filename");
});
