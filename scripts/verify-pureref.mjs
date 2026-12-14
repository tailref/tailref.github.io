// Structural and SEO checks for the localized PureRef comparison pages.
// Run with: node scripts/verify-pureref.mjs [lang ...]

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseHTML } from "linkedom";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SITE = "https://tailref.github.io";
const PAGE = "pureref-alternative.html";
const LANGS = JSON.parse(fs.readFileSync(path.join(ROOT, "i18n", "languages.json"), "utf8"));
const issues = [];
const only = new Set(process.argv.slice(2));

for (const lang of LANGS) {
  if (only.size && !only.has(lang.code)) continue;
  const file = lang.code === "en"
    ? path.join(ROOT, PAGE)
    : path.join(ROOT, lang.path.replace(/^\/|\/$/g, ""), PAGE);
  if (!fs.existsSync(file)) {
    issues.push(`${lang.code}: missing ${file}`);
    continue;
  }
  const { document } = parseHTML(fs.readFileSync(file, "utf8"));
  const pageUrl = `${SITE}${lang.path}${PAGE}`;
  const htmlLang = document.documentElement.getAttribute("lang");
  const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute("href");
  const alternates = [...document.querySelectorAll('link[rel="alternate"][hreflang]')].map((el) => ({
    hreflang: el.getAttribute("hreflang"),
    href: el.getAttribute("href"),
  }));
  const langLinks = document.querySelectorAll(".lang-menu a").length;
  const rows = document.querySelectorAll(".post-body table tbody tr").length;
  const faqVisible = document.querySelectorAll(".post-body h3").length;
  const jsonLd = document.querySelector('script[type="application/ld+json"]');
  let graph = null;
  if (jsonLd) {
    try {
      graph = JSON.parse(jsonLd.textContent)["@graph"];
    } catch (error) {
      issues.push(`${lang.code}: invalid JSON-LD: ${error.message}`);
    }
  }
  const faqSchema = graph?.find((node) => node["@type"] === "FAQPage");
  const ogLocale = document.querySelector('meta[property="og:locale"]')?.getAttribute("content");
  const statsLabel = document.querySelector('.foot-legal a[href="/stats/"]')?.textContent;
  const privacyLabel = document.querySelector('.foot-legal a[href="/privacy.html"]')?.textContent;
  const downloadHref = document.querySelector(".head-actions .btn")?.getAttribute("href");
  const brandHref = document.querySelector(".brand")?.getAttribute("href");
  const hasAnalytics = [...document.querySelectorAll("script[src]")].some((el) => el.getAttribute("src") === "/analytics.js");

  const localFile = (href) => {
    const clean = href.split("#")[0].split("?")[0];
    if (!clean || !clean.startsWith("/")) return null;
    if (clean === "/") return path.join(ROOT, "index.html");
    if (clean.endsWith("/")) return path.join(ROOT, clean.slice(1), "index.html");
    return path.join(ROOT, clean.slice(1));
  };
  for (const el of document.querySelectorAll("[href], [src]")) {
    for (const attr of ["href", "src"]) {
      const value = el.getAttribute(attr);
      if (!value || !value.startsWith("/")) continue;
      const target = localFile(value);
      if (target && !fs.existsSync(target)) issues.push(`${lang.code}: broken internal ${attr} ${value}`);
    }
  }

  if (htmlLang !== lang.hreflang) issues.push(`${lang.code}: html lang ${htmlLang}`);
  if (canonical !== pageUrl) issues.push(`${lang.code}: canonical ${canonical}`);
  if (alternates.length !== 11) issues.push(`${lang.code}: ${alternates.length} alternates`);
  if (!alternates.some((a) => a.hreflang === lang.hreflang && a.href === pageUrl)) issues.push(`${lang.code}: self alternate missing`);
  if (!alternates.some((a) => a.hreflang === "x-default" && a.href === `${SITE}/${PAGE}`)) issues.push(`${lang.code}: x-default wrong`);
  if (langLinks !== 10) issues.push(`${lang.code}: ${langLinks} language links`);
  const expectedRows = lang.code === "en" ? 13 : 12;
  const expectedFaq = lang.code === "en" ? 8 : 7;
  if (rows !== expectedRows) issues.push(`${lang.code}: ${rows} table rows (expected ${expectedRows})`);
  if (faqVisible !== expectedFaq) issues.push(`${lang.code}: ${faqVisible} FAQ headings (expected ${expectedFaq})`);
  if (faqSchema?.mainEntity?.length !== expectedFaq) issues.push(`${lang.code}: ${faqSchema?.mainEntity?.length} FAQ schema entries (expected ${expectedFaq})`);
  if (ogLocale !== lang.ogLocale) issues.push(`${lang.code}: og:locale ${ogLocale}`);
  if (!statsLabel || !privacyLabel) issues.push(`${lang.code}: footer labels missing`);
  if (downloadHref !== `${lang.path}#download`) issues.push(`${lang.code}: download href ${downloadHref}`);
  if (brandHref !== lang.path) issues.push(`${lang.code}: brand href ${brandHref}`);
  if (!hasAnalytics) issues.push(`${lang.code}: analytics missing`);

  console.log(`${lang.code.padEnd(5)} ok lang=${htmlLang} alts=${alternates.length} links=${langLinks} rows=${rows} faq=${faqVisible}/${faqSchema?.mainEntity?.length} footer=${statsLabel}/${privacyLabel}`);
}

if (issues.length) {
  console.error("\nISSUES:");
  for (const issue of issues) console.error("- " + issue);
  process.exit(1);
}
console.log("\nAll checked comparison pages passed.");
