// Builds the ten localized homepages from i18n/template.html and i18n/*.json.
// Run with: node scripts/build-i18n.mjs
//
// The translated JSON files are maintained in i18n/. Unit order must match the
// extraction walk below; a mismatch stops the build instead of shipping a page
// with English text leaking in.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseHTML } from "linkedom";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SITE = "https://tailref.github.io";
const TEMPLATE = path.join(ROOT, "i18n", "template.html");
const LANGS = JSON.parse(fs.readFileSync(path.join(ROOT, "i18n", "languages.json"), "utf8"));
const EN = JSON.parse(fs.readFileSync(path.join(ROOT, "i18n", "en.json"), "utf8"));

const BLOCK = new Set(["H1","H2","H3","H4","H5","H6","P","LI","FIGCAPTION","BLOCKQUOTE","TD","TH","SUMMARY","DT","DD","BUTTON","A","SPAN","STRONG","EM","LABEL"]);
const INLINE = new Set(["A","SPAN","STRONG","EM","CODE","BR","IMG","SVG","SUP","SUB","SMALL","B","I","U","MARK","TIME","ABBR","CITE","Q","S","DEL","INS","KBD","SAMP","VAR","WBR"]);
const SKIP = new Set(["SCRIPT","STYLE","CODE","PRE","SVG","NOSCRIPT"]);
const SKIP_SEL = [".brand-text", ".brand", ".nav-btn", ".os-icon", ".head-link", ".lang-switch"];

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
  // Sections marked data-en-only stay in English on every locale. New copy is
  // never machine-translated; it ships as written until a human translates it.
  if (el.hasAttribute("data-en-only")) return;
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
const looseKey = (value) => clean(value).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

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

function localizeUrls(document, lang) {
  const rewrite = (value) => {
    if (!value) return value;
    if (/^(?:[a-z]+:|\/\/|#|data:|\/)/i.test(value)) return value;
    if (value === "./") return lang.path;
    if (value === "news/") return "/news/";
    if (value.startsWith("assets/") || value.startsWith("news/")) return `/${value}`;
    if (value === "pureref-alternative.html") return `${lang.path}pureref-alternative.html`;
    if (/^(?:styles|main|nav|releases|analytics)\.(?:css|js)$/.test(value)) return `/${value}`;
    if (value === "feed.xml") return "/feed.xml";
    if (value === "news.json") return "/news.json";
    return value;
  };

  for (const el of document.querySelectorAll("[href], [src], [poster]")) {
    for (const attr of ["href", "src", "poster"]) {
      const value = el.getAttribute(attr);
      if (value) el.setAttribute(attr, rewrite(value));
    }
  }
  for (const el of document.querySelectorAll("[srcset]")) {
    const value = el.getAttribute("srcset");
    if (!value) continue;
    el.setAttribute(
      "srcset",
      value
        .split(",")
        .map((part) => {
          const trimmed = part.trim();
          const [url, ...descriptor] = trimmed.split(/\s+/);
          return [rewrite(url), ...descriptor].join(" ");
        })
        .join(", ")
    );
  }
  for (const el of document.querySelectorAll("[data-news-base], [data-news-feed]")) {
    for (const attr of ["data-news-base", "data-news-feed"]) {
      const value = el.getAttribute(attr);
      if (value) el.setAttribute(attr, rewrite(value));
    }
  }
}

function addFooterLinks(document, lang) {
  const columns = document.querySelectorAll(".foot-cols > div");
  const project = columns[columns.length - 1];
  if (!project) return;
  const links = [
    ["/stats/", lang.statsLabel],
    ["/privacy.html", lang.privacyLabel],
  ];
  for (const [href, label] of links) {
    const link = document.createElement("a");
    link.setAttribute("href", href);
    link.textContent = label;
    project.appendChild(link);
  }
}

function rewriteJsonLd(document, lang, data, unitMap) {
  const script = document.querySelector('script[type="application/ld+json"]');
  if (!script) return;
  const json = JSON.parse(script.textContent);
  const pageUrl = `${SITE}${lang.path}`;
  const graph = json["@graph"] || [];

  for (const node of graph) {
    if (node["@type"] === "WebSite") {
      node.url = pageUrl;
      node["@id"] = `${pageUrl}#website`;
      node.inLanguage = lang.hreflang;
      node.description = data.meta.siteDescription;
    }
    if (node["@type"] === "Organization") {
      node.description = data.meta.orgDescription;
    }
    if (node["@type"] === "SoftwareApplication") {
      node["@id"] = `${pageUrl}#app`;
      node.inLanguage = lang.hreflang;
      node.description = data.meta.schemaDescription;
      node.applicationSubCategory = data.meta.schemaSubCategory;
      node.keywords = data.meta.schemaKeywords;
      node.featureList = data.meta.featureList;
      node.downloadUrl = `${pageUrl}#download`;
      node.installUrl = `${pageUrl}#download`;
    }
  }

  const faq = graph.find((node) => node["@type"] === "FAQPage");
  if (faq) {
    const details = [...document.querySelectorAll("#faq details")];
    const entries = details
      .map((detail) => ({
        q: clean(detail.querySelector("summary")?.textContent),
        a: clean(detail.querySelector("p")?.textContent),
      }))
      .filter((entry) => entry.q && entry.a);

    if (entries.length >= 3) {
      faq["@id"] = `${pageUrl}#faq`;
      faq.inLanguage = lang.hreflang;
      faq.mainEntity = entries.map((entry) => ({
        "@type": "Question",
        name: entry.q,
        acceptedAnswer: { "@type": "Answer", text: entry.a },
      }));
    } else {
      const index = graph.indexOf(faq);
      if (index >= 0) graph.splice(index, 1);
      console.warn(`${lang.code}: FAQ JSON-LD omitted because the visible FAQ could not be read`);
    }
  }

  json["@graph"] = graph;
  script.textContent = JSON.stringify(json, null, 2);
}

function buildLanguage(lang) {
  const isEnglish = lang.code === "en";
  const data = isEnglish ? EN : JSON.parse(fs.readFileSync(path.join(ROOT, "i18n", `${lang.code}.json`), "utf8"));
  let source = fs.readFileSync(TEMPLATE, "utf8");
  if (!isEnglish) source = source.replace(/<!-- redirect:start -->[\s\S]*?<!-- redirect:end -->\s*/, "");

  const { document } = parseHTML(source);
  document.documentElement.setAttribute("lang", lang.hreflang);

  const allElements = unitElements(document);
  const originals = [...new Set(allElements.map((el) => clean(el.innerHTML)))];
  assertUnits(lang.code, originals, data.units);

  const unitMap = new Map();
  const translatedByOriginal = new Map();
  originals.forEach((original, index) => {
    const translated = isEnglish ? original : data.units[index];
    translatedByOriginal.set(original, translated);
    if (!isEnglish) structuralCheck(lang.code, original, translated);
    const key = plainText(original);
    if (key && !unitMap.has(key)) unitMap.set(key, plainText(translated));
    const loose = looseKey(plainText(original));
    if (loose && !unitMap.has(`loose:${loose}`)) unitMap.set(`loose:${loose}`, plainText(translated));
  });

  if (!isEnglish) {
    allElements.forEach((el) => {
      const original = clean(el.innerHTML);
      const translated = translatedByOriginal.get(original);
      if (translated != null) el.innerHTML = translated;
    });
  }

  const pageUrl = `${SITE}${lang.path}`;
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

  const canonical = document.querySelector('link[rel="canonical"]');
  if (canonical) canonical.setAttribute("href", pageUrl);

  document.querySelectorAll('link[rel="alternate"][hreflang]').forEach((el) => el.remove());
  let anchor = canonical;
  for (const item of LANGS) {
    const link = document.createElement("link");
    link.setAttribute("rel", "alternate");
    link.setAttribute("hreflang", item.hreflang);
    link.setAttribute("href", `${SITE}${item.path}`);
    anchor.after(link);
    anchor = link;
  }
  const fallback = document.createElement("link");
  fallback.setAttribute("rel", "alternate");
  fallback.setAttribute("hreflang", "x-default");
  fallback.setAttribute("href", SITE + "/");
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

  const navButton = document.querySelector(".nav-btn");
  if (navButton) navButton.setAttribute("aria-label", data.ui.menu);
  const nav = document.querySelector(".site-nav");
  if (nav) nav.setAttribute("aria-label", data.ui.mainNav);
  const sourceLink = document.querySelector('.head-actions a[href*="github.com/Roxsmb/tailref"]');
  if (sourceLink) sourceLink.setAttribute("aria-label", data.ui.sourceCode);
  const supportLink = document.querySelector(".head-link-support");
  if (supportLink) supportLink.setAttribute("aria-label", data.ui.supportLabel);
  const supportText = document.querySelector(".head-link-support .support-text");
  if (supportText && data.ui.support) supportText.textContent = data.ui.support;
  const pillars = document.querySelector(".pillars[aria-label]");
  if (pillars && data.ui.whatTailRefDoes) pillars.setAttribute("aria-label", data.ui.whatTailRefDoes);
  const footerNav = document.querySelector(".foot-cols[aria-label]");
  if (footerNav && data.ui.footerLabel) footerNav.setAttribute("aria-label", data.ui.footerLabel);

  const langSwitch = document.querySelector(".lang-switch");
  if (langSwitch) {
    const summary = langSwitch.querySelector("summary");
    if (summary) summary.setAttribute("aria-label", data.ui.languageLabel);
    const code = langSwitch.querySelector(".lang-code");
    if (code) code.textContent = lang.short;
    const menu = langSwitch.querySelector(".lang-menu");
    if (menu) {
      menu.replaceChildren(
        ...LANGS.map((item) => {
          const link = document.createElement("a");
          link.setAttribute("href", item.path);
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

  addFooterLinks(document, lang);

  if (!isEnglish) {
    const mainScript = [...document.querySelectorAll("script[src]")].find((el) => /\/?main\.js$/.test(el.getAttribute("src") || ""));
    if (mainScript) {
      const i18n = document.createElement("script");
      i18n.textContent = `window.TAILREF_I18N = ${JSON.stringify({
        downloadWindows: data.ui.downloadWindows,
        downloadMacos: data.ui.downloadMacos,
        downloadLinux: data.ui.downloadLinux,
        windows: data.ui.windows,
        macos: data.ui.macos,
        linux: data.ui.linux,
        osHint: data.ui.osHint,
      })};`;
      mainScript.before(i18n);
    }
    // Release cards are English-only; keep the translated static cards.
    document.querySelectorAll('script[src*="releases.js"]').forEach((el) => el.remove());
    localizeUrls(document, lang);
  }

  rewriteJsonLd(document, lang, data, unitMap);

  const outDir = isEnglish ? ROOT : path.join(ROOT, lang.path.replace(/^\/|\/$/g, ""));
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, "index.html");
  fs.writeFileSync(outFile, `${document.toString()}\n`);
  console.log(`built ${lang.code.padEnd(5)} -> ${path.relative(ROOT, outFile)}`);
}

for (const lang of LANGS) {
  if (lang.code === "en") {
    // The English homepage is hand-authored (art direction, 1.4.6 video section).
    // Keep it out of the generator so a build can never overwrite it.
    console.log("skip  en    -> index.html is hand-built, not generated");
    continue;
  }
  if (!fs.existsSync(path.join(ROOT, "i18n", `${lang.code}.json`))) {
    console.warn(`skip ${lang.code}: i18n/${lang.code}.json not found`);
    continue;
  }
  buildLanguage(lang);
}

/* ------------------------------------------------------------------ sitemap */

function sitemapEntry({ loc, lastmod, changefreq, priority, alternates, images, xDefault = `${SITE}/` }) {
  const xml = (value) =>
    String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  const lines = [
    "  <url>",
    `    <loc>${xml(loc)}</loc>`,
    `    <lastmod>${lastmod}</lastmod>`,
    `    <changefreq>${changefreq}</changefreq>`,
    `    <priority>${priority}</priority>`,
  ];
  if (alternates) {
    for (const alt of alternates) {
      lines.push(`    <xhtml:link rel="alternate" hreflang="${alt.hreflang}" href="${xml(alt.href)}"/>`);
    }
    lines.push(`    <xhtml:link rel="alternate" hreflang="x-default" href="${xml(xDefault)}"/>`);
  }
  if (images) {
    for (const image of images) {
      lines.push("    <image:image>");
      lines.push(`      <image:loc>${xml(image.loc)}</image:loc>`);
      if (image.title) lines.push(`      <image:title>${xml(image.title)}</image:title>`);
      lines.push("    </image:image>");
    }
  }
  lines.push("  </url>");
  return lines.join("\n");
}

const today = new Date().toISOString().slice(0, 10);
const alternates = LANGS.map((lang) => ({ hreflang: lang.hreflang, href: `${SITE}${lang.path}` }));
const comparisonAlternates = LANGS.map((lang) => ({
  hreflang: lang.hreflang,
  href: `${SITE}${lang.path}pureref-alternative.html`,
}));
const newsPages = [
  ["news/tailref-is-now-playable-in-your-browser.html", "2026-11-24", "0.7"],
  ["news/tailref-studio-144-is-out-now-on-macos.html", "2026-11-24", "0.7"],
  ["news/tailref-studio-143-is-out-now-on-linux.html", "2026-11-23", "0.6"],
  ["news/tailref-studio-142-is-out-and-it-updates-itself-now.html", "2026-11-21", "0.6"],
  ["news/release.html", "2026-12-08", "0.5"],
];

const guidePages = [
  {
    slug: "3d-pose",
    priority: "0.8",
    images: [
      { loc: `${SITE}/assets/guide-3d/og-3d.jpg`, title: "A posed mannequin in TailRef Studio's 3D room" },
      { loc: `${SITE}/assets/guide-3d/hero.webp`, title: "The full TailRef Studio 3D workspace" },
    ],
  },
  {
    slug: "reference-board",
    priority: "0.8",
    images: [
      { loc: `${SITE}/assets/guide-ref/og-ref.jpg`, title: "TailRef Studio reference board with images and palettes" },
      { loc: `${SITE}/assets/guide-ref/hero.webp`, title: "The TailRef Studio reference board" },
    ],
  },
  {
    slug: "drawing",
    priority: "0.8",
    images: [
      { loc: `${SITE}/assets/guide-draw/og-draw.jpg`, title: "The TailRef Studio drawing desk" },
      { loc: `${SITE}/assets/guide-draw/hero.webp`, title: "The TailRef Studio drawing workspace" },
    ],
  },
];

const entries = [
  ...LANGS.map((lang) =>
    sitemapEntry({
      loc: `${SITE}${lang.path}`,
      lastmod: today,
      changefreq: "weekly",
      priority: lang.code === "en" ? "1.0" : "0.9",
      alternates,
    })
  ),
  ...guidePages.map(({ slug, priority, images }) =>
    sitemapEntry({
      loc: `${SITE}/${slug}/`,
      lastmod: "2026-12-14",
      changefreq: "monthly",
      priority,
      images,
    })
  ),
  ...LANGS.map((lang) =>
    sitemapEntry({
      loc: `${SITE}${lang.path}pureref-alternative.html`,
      lastmod: lang.code === "en" ? "2026-12-14" : "2026-12-08",
      changefreq: "monthly",
      priority: lang.code === "en" ? "0.9" : "0.8",
      alternates: comparisonAlternates,
      xDefault: `${SITE}/pureref-alternative.html`,
    })
  ),
  sitemapEntry({
    loc: `${SITE}/support/`,
    lastmod: "2026-12-14",
    changefreq: "yearly",
    priority: "0.5",
  }),
  sitemapEntry({
    loc: `${SITE}/privacy.html`,
    lastmod: today,
    changefreq: "yearly",
    priority: "0.3",
  }),
  sitemapEntry({
    loc: `${SITE}/news/`,
    lastmod: today,
    changefreq: "weekly",
    priority: "0.8",
  }),
  ...newsPages.map(([file, lastmod, priority]) =>
    sitemapEntry({
      loc: `${SITE}/${file}`,
      lastmod,
      changefreq: "monthly",
      priority,
    })
  ),
];

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${entries.join("\n")}
</urlset>
`;
fs.writeFileSync(path.join(ROOT, "sitemap.xml"), sitemap);
console.log(`built sitemap.xml (${entries.length} URLs)`);

