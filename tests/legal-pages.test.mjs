import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const privacy = await readFile(new URL("../app/privacy-policy/page.tsx", import.meta.url), "utf8");
const terms = await readFile(new URL("../app/terms-of-service/page.tsx", import.meta.url), "utf8");
const homepage = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
const sitemap = await readFile(new URL("../app/sitemap.ts", import.meta.url), "utf8");

test("privacy page is public, canonical, and discloses privacy/data practices", () => {
  assert.match(privacy, /https:\/\/www\.linkoteq\.com\/privacy-policy/);
  assert.match(privacy, /robots: \{ index: true, follow: true \}/);
  assert.match(privacy, /PIPEDA/);
  assert.match(privacy, /Linkoteq Technology Inc\./);
  assert.match(privacy, /1842212-5/);
  assert.match(privacy, /Google Analytics 4/);
  assert.match(privacy, /Search Console/);
  assert.match(privacy, /Google Business Profile/);
  assert.match(privacy, /internal SEO reporting/);
  assert.match(privacy, /API Services User Data Policy/);
  assert.match(privacy, /retention/i);
  assert.match(privacy, /delete/i);
  assert.match(privacy, /admin@linkoteq\.com/);
  assert.doesNotMatch(privacy, /requireAuthenticatedUser|redirect\(/);
});

test("terms page is public and includes engineering and Google-data terms", () => {
  assert.match(terms, /https:\/\/www\.linkoteq\.com\/terms-of-service/);
  assert.match(terms, /robots: \{ index: true, follow: true \}/);
  assert.match(terms, /qualified professional engineer/);
  assert.match(terms, /Linkoteq Technology Inc\./);
  assert.match(terms, /1842212-5/);
  assert.match(terms, /independently reviewing the output/);
  assert.match(terms, /API Services User Data Policy/);
  assert.match(terms, /internal SEO reporting/);
  assert.match(terms, /Nothing in these Terms excludes or limits/);
  assert.doesNotMatch(terms, /requireAuthenticatedUser|redirect\(/);
});

test("both policy links are in the homepage footer and sitemap", () => {
  for (const path of ["/privacy-policy", "/terms-of-service"]) {
    assert.ok(homepage.includes(`href=\"${path}\"`), `${path} missing from homepage footer`);
    assert.ok(sitemap.includes(`origin+\"${path}\"`), `${path} missing from sitemap`);
  }
});
