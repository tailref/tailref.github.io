// Builds the localized PureRef comparison pages from i18n/pureref-template.html
// and i18n/pureref/*.json.
//
// Run with: node scripts/build-pureref.mjs
// Extract the English unit list after editing the template:
//   node scripts/build-pureref.mjs --extract
//
// The English comparison page is hand-authored and skipped, so editing it is
// never overwritten by a build. Localized pages still follow the template.
// Unit order must match the template walk below. A mismatch stops the build
// instead of shipping a page with English text leaking in.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseHTML } from "linkedom";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SITE = "https://tailref.github.io";
const TEMPLATE = path.join(ROOT, "i18n", "pureref-template.html");
const LANGS = JSON.parse(fs.readFileSync(path.join(ROOT, "i18n", "languages.json"), "utf8"));
const EN = JSON.parse(fs.readFileSync(path.join(ROOT, "i18n", "pureref", "en.json"), "utf8"));
const PAGE = "pureref-alternative.html";
const PUBLISHED = "2026-11-25";
const MODIFIED = "2026-12-14";

const BLOCK = new Set(["H1","H2","H3","H4","H5","H6","P","LI","FIGCAPTION","BLOCKQUOTE","TD","TH","SUMMARY","DT","DD","BUTTON","A","SPAN","STRONG","EM","LABEL"]);
const INLINE = new Set(["A","SPAN","STRONG","EM","CODE","BR","IMG","SVG","SUP","SUB","SMALL","B","I","U","MARK","TIME","ABBR","CITE","Q","S","DEL","INS","KBD","SAMP","VAR","WBR"]);
const SKIP = new Set(["SCRIPT","STYLE","CODE","PRE","SVG","NOSCRIPT"]);
const SKIP_SEL = [".brand-text", ".brand", ".nav-btn", ".os-icon", ".head-link", ".lang-switch", ".foot-legal"];

const clean = (value) => String(value || "").replace(/\s+/g, " ").trim();
const hasLetters = (value) => /[\p{L}]/u.test(value);

function hasBlockChild(el) {
  for (const child of el.children) {
    if (SKIP.has(child.tagName) || INLINE.has(child.tagName)) continue;
    return true;
  }
  return false;
}

function hasSkipDescendant(el) {
  return el.querySelector("svg, img, .os-icon, .brand-text");
}

function skipEl(el) {
  for (const selector of SKIP_SEL) if (el.matches(selector)) return true;
  if (el.getAttribute("aria-hidden") === "true" && !clean(el.textContent)) return true;
  return false;
}

function walk(el, units) {
  if (SKIP.has(el.tagName) || skipEl(el)) return;
  const isUnit = BLOCK.has(el.tagName) && !hasBlockChild(el) && !hasSkipDescendant(el);
  if (isUnit) {
    const inner = clean(el.innerHTML);
    const text = clean(el.textContent);
    if (inner && hasLetters(text)) units.push(el);
    return;
  }
  for (const child of el.children) walk(child, units);
}

function unitElements(document) {
  const units = [];
  walk(document.body, units);
  return units;
}

const scratch = parseHTML("<div></div>").document;
function plainText(html) {
  const div = scratch.createElement("div");
  div.innerHTML = html;
  return clean(div.textContent);
}

function setMeta(document, selector, value) {
  const el = document.querySelector(selector);
  if (el && value != null) el.setAttribute("content", value);
}

function replaceAllMeta(document, selector) {
  document.querySelectorAll(selector).forEach((el) => el.remove());
}

function assertUnits(name, elements, units) {
  if (elements.length !== units.length) {
    throw new Error(`${name}: template has ${elements.length} units but translation has ${units.length}`);
  }
}

function structuralCheck(name, source, translated) {
  const count = (value, pattern) => (value.match(pattern) || []).length;
  const tags = [/<a\b/gi, /<strong\b/gi, /<em\b/gi, /<code\b/gi, /<span\b/gi, /<li\b/gi];
  for (const pattern of tags) {
    if (count(source, pattern) !== count(translated, pattern)) {
      console.warn(`${name}: tag count differs for ${pattern}: ${count(source, pattern)} -> ${count(translated, pattern)}`);
    }
  }
  if (source === translated && plainText(source).length > 40) {
    console.warn(`${name}: untranslated long unit: ${plainText(source).slice(0, 70)}`);
  }
}

function localizeHomeLinks(document, lang) {
  // Keep support, news, privacy and stats in English; localize every link
  // that has a translated destination.
  const guidePaths = ["/3d-pose/", "/reference-board/", "/drawing/"];
  const localize = (value) => {
    if (!value) return value;
    if (value === "/" || value === "/index.html") return lang.path;
    if (value.startsWith("/#")) return `${lang.path}${value.slice(1)}`;
    if (value.startsWith("/index.html#")) return `${lang.path}${value.slice("/index.html".length)}`;
    if (value === `/${PAGE}`) return `${lang.path}${PAGE}`;
    if (guidePaths.includes(value)) return `${lang.path}${value.slice(1)}`;
    return value;
  };
  for (const el of document.querySelectorAll("[href]")) {
    const value = el.getAttribute("href");
    if (!value) continue;
    el.setAttribute("href", localize(value));
  }
}

function buildLangSwitch(document, lang, data) {
  const langSwitch = document.querySelector(".lang-switch");
  if (!langSwitch) return;
  const summary = langSwitch.querySelector("summary");
  if (summary) summary.setAttribute("aria-label", data.ui.languageLabel);
  const code = langSwitch.querySelector(".lang-code");
  if (code) code.textContent = lang.short;
  const menu = langSwitch.querySelector(".lang-menu");
  if (menu) {
    menu.replaceChildren(
      ...LANGS.map((item) => {
        const link = document.createElement("a");
        link.setAttribute("href", `${item.path}${PAGE}`);
        link.setAttribute("hreflang", item.hreflang);
        link.setAttribute("lang", item.hreflang);
        link.setAttribute("data-lang", item.code);
        if (item.code === lang.code) link.setAttribute("aria-current", "true");
        link.textContent = item.name;
        return link;
      })
    );
  }
}

function addAlternates(document, lang, pageUrl) {
  const canonical = document.querySelector('link[rel="canonical"]');
  if (canonical) canonical.setAttribute("href", pageUrl);

  document.querySelectorAll('link[rel="alternate"][hreflang]').forEach((el) => el.remove());
  let anchor = canonical;
  for (const item of LANGS) {
    const link = document.createElement("link");
    link.setAttribute("rel", "alternate");
    link.setAttribute("hreflang", item.hreflang);
    link.setAttribute("href", `${SITE}${item.path}${PAGE}`);
    anchor.after(link);
    anchor = link;
  }
  const fallback = document.createElement("link");
  fallback.setAttribute("rel", "alternate");
  fallback.setAttribute("hreflang", "x-default");
  fallback.setAttribute("href", `${SITE}/${PAGE}`);
  anchor.after(fallback);

  replaceAllMeta(document, 'meta[property="og:locale:alternate"]');
  const ogLocale = document.querySelector('meta[property="og:locale"]');
  if (ogLocale) {
    let localeAnchor = ogLocale;
    for (const item of LANGS) {
      if (item.code === lang.code) continue;
      const meta = document.createElement("meta");
      meta.setAttribute("property", "og:locale:alternate");
      meta.setAttribute("content", item.ogLocale);
      localeAnchor.after(meta);
      localeAnchor = meta;
    }
  }
}

function rewriteJsonLd(document, lang, data, pageUrl) {
  const faqEntries = [...document.querySelectorAll(".post-body h3")]
    .map((heading) => ({
      q: clean(heading.textContent),
      a: clean(heading.nextElementSibling?.textContent),
    }))
    .filter((entry) => entry.q && entry.a);

  const graph = [
    {
      "@type": "WebPage",
      "@id": `${pageUrl}#page`,
      url: pageUrl,
      name: data.meta.pageName,
      description: data.meta.pageDescription,
      inLanguage: lang.hreflang,
      isPartOf: { "@id": `${SITE}${lang.path}#website` },
      about: { "@id": `${SITE}${lang.path}#app` },
      mainEntity: { "@id": `${SITE}${lang.path}#app` },
      datePublished: PUBLISHED,
      dateModified: MODIFIED,
      breadcrumb: { "@id": `${pageUrl}#breadcrumb` },
    },
    {
      "@type": "BreadcrumbList",
      "@id": `${pageUrl}#breadcrumb`,
      itemListElement: [
        { "@type": "ListItem", "position": 1, "name": data.meta.breadcrumbHome, "item": `${SITE}${lang.path}` },
        { "@type": "ListItem", "position": 2, "name": data.meta.breadcrumbPage, "item": pageUrl },
      ],
    },
  ];

  if (faqEntries.length >= 3) {
    graph.push({
      "@type": "FAQPage",
      "@id": `${pageUrl}#faq`,
      inLanguage: lang.hreflang,
      mainEntity: faqEntries.map((entry) => ({
        "@type": "Question",
        name: entry.q,
        acceptedAnswer: { "@type": "Answer", text: entry.a },
      })),
    });
  }

  // The English template carries its own JSON-LD; localized pages get a fresh
  // graph with localized URLs and copy.
  document.querySelectorAll('script[type="application/ld+json"]').forEach((el) => el.remove());

  const script = document.createElement("script");
  script.setAttribute("type", "application/ld+json");
  script.textContent = JSON.stringify({ "@context": "https://schema.org", "@graph": graph }, null, 2);
  document.head.appendChild(script);
}

function buildLanguage(lang) {
  const isEnglish = lang.code === "en";
  const data = isEnglish
    ? EN
    : JSON.parse(fs.readFileSync(path.join(ROOT, "i18n", "pureref", `${lang.code}.json`), "utf8"));
  const source = fs.readFileSync(TEMPLATE, "utf8");
  const { document } = parseHTML(source);
  document.documentElement.setAttribute("lang", lang.hreflang);

  const allElements = unitElements(document);
  const originals = allElements.map((el) => clean(el.innerHTML));
  assertUnits(lang.code, allElements, data.units);

  allElements.forEach((el, index) => {
    const translated = isEnglish ? originals[index] : data.units[index];
    if (!isEnglish) structuralCheck(lang.code, originals[index], translated);
    el.innerHTML = translated;
  });

  const pageUrl = `${SITE}${lang.path}${PAGE}`;
  const title = document.querySelector("title");
  if (title) title.textContent = data.meta.title;
  setMeta(document, 'meta[name="description"]', data.meta.description);
  setMeta(document, 'meta[property="og:title"]', data.meta.ogTitle);
  setMeta(document, 'meta[property="og:description"]', data.meta.ogDescription);
  setMeta(document, 'meta[property="og:url"]', pageUrl);
  setMeta(document, 'meta[property="og:locale"]', lang.ogLocale);
  setMeta(document, 'meta[property="og:image:alt"]', data.meta.ogImageAlt);
  setMeta(document, 'meta[name="twitter:title"]', data.meta.twitterTitle);
  setMeta(document, 'meta[name="twitter:description"]', data.meta.twitterDescription);
  setMeta(document, 'meta[name="twitter:image:alt"]', data.meta.twitterImageAlt);

  addAlternates(document, lang, pageUrl);

  const navButton = document.querySelector(".nav-btn");
  if (navButton) navButton.setAttribute("aria-label", data.ui.menu);
  const nav = document.querySelector(".site-nav");
  if (nav) nav.setAttribute("aria-label", data.ui.mainNav);
  const supportLink = document.querySelector(".head-link-support");
  if (supportLink) supportLink.setAttribute("aria-label", data.ui.supportLabel);
  const supportText = document.querySelector(".head-link-support .support-text");
  if (supportText) supportText.textContent = data.ui.support;

  buildLangSwitch(document, lang, data);
  localizeHomeLinks(document, lang);

  const statsLink = document.querySelector('.foot-legal a[href="/stats/"]');
  if (statsLink) statsLink.textContent = lang.statsLabel;
  const privacyLink = document.querySelector('.foot-legal a[href="/privacy.html"]');
  if (privacyLink) privacyLink.textContent = lang.privacyLabel;

  rewriteJsonLd(document, lang, data, pageUrl);

  const outDir = isEnglish ? ROOT : path.join(ROOT, lang.path.replace(/^\/|\/$/g, ""));
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, PAGE);
  fs.writeFileSync(outFile, `${document.toString().replace(/\n+$/, "")}\n`);
  console.log(`built ${lang.code.padEnd(5)} -> ${path.relative(ROOT, outFile)}`);
}

/* ---------------------------------------------------------------- extract */

if (process.argv.includes("--extract")) {
  const { document } = parseHTML(fs.readFileSync(TEMPLATE, "utf8"));
  const units = unitElements(document).map((el) => clean(el.innerHTML));
  const output = { ...EN, units };
  fs.writeFileSync(path.join(ROOT, "i18n", "pureref", "en.json"), `${JSON.stringify(output, null, 2)}\n`);
  console.log(`extracted ${units.length} units -> i18n/pureref/en.json`);
  process.exit(0);
}

/* ------------------------------------------------------------------ build */

for (const lang of LANGS) {
  if (lang.code === "en") {
    // The English comparison page is hand-authored with the current copy,
    // table, FAQ and support link. Never regenerate or overwrite it.
    console.log("skip  en    -> pureref-alternative.html is hand-built, not generated");
    continue;
  }
  if (!fs.existsSync(path.join(ROOT, "i18n", "pureref", `${lang.code}.json`))) {
    console.warn(`skip ${lang.code}: i18n/pureref/${lang.code}.json not found`);
    continue;
  }
  buildLanguage(lang);
}
