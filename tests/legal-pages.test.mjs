import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const privacy = await readFile(new URL("../app/privacy-policy/page.tsx", import.meta.url), "utf8");
const terms = await readFile(new URL("../app/terms-of-service/page.tsx", import.meta.url), "utf8");
const homepage = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
const sitemap = await readFile(new URL("../app/sitemap.ts", import.meta.url), "utf8");

test("privacy page is public, canonical, and discloses privacy/data practices", () => {
  assert.match(privacy, /const siteOrigin = "https:\/\/www\.linkoteq\.com"/);
  assert.match(privacy, /new URL\("\/privacy-policy", siteOrigin\)/);
  assert.match(privacy, /metadataBase: new URL\(siteOrigin\)/);
  assert.match(privacy, /application\/ld\+json/);
  assert.match(privacy, /"@type": "WebPage"/);
  assert.match(privacy, /robots: \{ index: true, follow: true \}/);
  assert.match(privacy, /PIPEDA/);
  assert.match(privacy, /Linkoteq Technology Inc\./);
  assert.match(privacy, /1842212-5/);
  assert.match(privacy, /Google Analytics 4/);
  assert.match(privacy, /Search Console/);
  assert.match(privacy, /Google Business Profile/);
  assert.match(privacy, /internal SEO reporting/);
  assert.match(privacy, /API Services User Data Policy/);
  assert.match(privacy, /Google API data and Limited Use/);
  assert.match(privacy, /data brokers or advertising platforms/);
  assert.match(privacy, /explicit opt-in/);
  assert.match(privacy, /cached reporting metrics/);
  assert.match(privacy, /On this page/);
  assert.match(privacy, /retention/i);
  assert.match(privacy, /delete/i);
  assert.match(privacy, /admin@linkoteq\.com/);
  assert.doesNotMatch(privacy, /requireAuthenticatedUser|redirect\(/);
});

test("terms page is public and includes engineering and Google-data terms", () => {
  assert.match(terms, /const siteOrigin = "https:\/\/www\.linkoteq\.com"/);
  assert.match(terms, /new URL\("\/terms-of-service", siteOrigin\)/);
  assert.match(terms, /metadataBase: new URL\(siteOrigin\)/);
  assert.match(terms, /application\/ld\+json/);
  assert.match(terms, /"@type": "WebPage"/);
  assert.match(terms, /robots: \{ index: true, follow: true \}/);
  assert.match(terms, /licensed professional engineer/);
  assert.match(terms, /P\.Eng\., P\.E\./);
  assert.match(terms, /structural drawing sheets/);
  assert.match(terms, /building-code requirements/);
  assert.match(terms, /peer review/);
  assert.match(terms, /general-purpose public AI models/);
  assert.match(terms, /Linkoteq Technology Inc\./);
  assert.match(terms, /1842212-5/);
  assert.match(terms, /independently checked and approved/);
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
