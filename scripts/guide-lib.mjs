// Shared helpers for the localized field guides.
//
// The English guide pages are the structural source. Each locale supplies a
// JSON file with translated meta values plus translations for every visible
// text unit and every alt/aria-label value. Unit keys are the exact inner HTML
// from the English page, so a translated string must keep the same inline tags
// and links as the source.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseHTML } from "linkedom";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const SITE = "https://tailref.github.io";
export const LANGS = JSON.parse(fs.readFileSync(path.join(ROOT, "i18n", "languages.json"), "utf8"));
export const GUIDE_SLUGS = ["3d-pose", "reference-board", "drawing"];

// "/" + "3d-pose/" must not become "//3d-pose/".
export const guidePath = (lang, slug) => `${lang.path === "/" ? "/" : lang.path}${slug}/`;
export const GUIDE_NAMES = {
  "3d-pose": { en: "3D Pose guide" },
  "reference-board": { en: "Reference board guide" },
  drawing: { en: "Drawing guide" },
};
export const MODIFIED = "2026-12-14";
export const LANGUAGE_LABELS = {
  en: "Language: English",
  tr: "Dil: Türkçe",
  de: "Sprache: Deutsch",
  es: "Idioma: Español",
  fr: "Langue : Français",
  ja: "言語: 日本語",
  ko: "언어: 한국어",
  "pt-BR": "Idioma: Português (Brasil)",
  ru: "Язык: Русский",
  "zh-CN": "语言：简体中文",
};
export const SECTION_LABELS = {
  en: "Guides",
  tr: "Rehberler",
  de: "Anleitungen",
  es: "Guías",
  fr: "Guides",
  ja: "ガイド",
  ko: "가이드",
  "pt-BR": "Guias",
  ru: "Руководства",
  "zh-CN": "指南",
};

const BLOCK = new Set(["H1","H2","H3","H4","H5","H6","P","LI","FIGCAPTION","BLOCKQUOTE","TD","TH","SUMMARY","DT","DD","BUTTON","A","SPAN","STRONG","EM","LABEL"]);
const INLINE = new Set(["A","SPAN","STRONG","EM","CODE","BR","IMG","SVG","SUP","SUB","SMALL","B","I","U","MARK","TIME","ABBR","CITE","Q","S","DEL","INS","KBD","SAMP","VAR","WBR"]);
const SKIP = new Set(["SCRIPT","STYLE","CODE","PRE","SVG","NOSCRIPT"]);
const SKIP_SEL = [".brand-text", ".brand", ".nav-btn", ".os-icon", ".lang-switch", ".foot-legal"];

export const clean = (value) => String(value || "").replace(/\s+/g, " ").trim();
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
  // Step titles are <b> elements, which are inline everywhere else, so they are
  // matched explicitly instead of widening the block set.
  const isStepTitle = el.matches(".step-t");
  const isUnit = (isStepTitle || BLOCK.has(el.tagName)) && !hasBlockChild(el) && !hasSkipDescendant(el);
  if (isUnit) {
    const inner = clean(el.innerHTML);
    const text = clean(el.textContent);
    if (inner && hasLetters(text)) units.push(el);
    return;
  }
  for (const child of el.children) walk(child, units);
}

export function unitElements(document) {
  const units = [];
  walk(document.body, units);
  return units;
}

export function attributeValues(document) {
  const values = new Set();
  for (const el of document.querySelectorAll("img[alt], [aria-label], [title]")) {
    if (el.closest(".lang-switch")) continue;
    for (const attr of ["alt", "aria-label", "title"]) {
      const value = clean(el.getAttribute(attr));
      if (value && hasLetters(value)) values.add(value);
    }
  }
  return [...values];
}

export function jsonLdGraph(document) {
  const script = document.querySelector('script[type="application/ld+json"]');
  if (!script) return null;
  return JSON.parse(script.textContent)["@graph"] || [];
}

export function extractSource(document) {
  const meta = {
    title: clean(document.querySelector("title")?.textContent),
    description: document.querySelector('meta[name="description"]')?.getAttribute("content") || "",
    ogTitle: document.querySelector('meta[property="og:title"]')?.getAttribute("content") || "",
    ogDescription: document.querySelector('meta[property="og:description"]')?.getAttribute("content") || "",
    ogImageAlt: document.querySelector('meta[property="og:image:alt"]')?.getAttribute("content") || "",
    twitterTitle: document.querySelector('meta[name="twitter:title"]')?.getAttribute("content") || "",
    twitterDescription: document.querySelector('meta[name="twitter:description"]')?.getAttribute("content") || "",
    twitterImageAlt: document.querySelector('meta[name="twitter:image:alt"]')?.getAttribute("content") || "",
    pageName: "",
    pageDescription: "",
    imageCaption: "",
    howToName: "",
    howToDescription: "",
    articleSection: "",
    legalNote: clean(document.querySelector(".foot-legal > span:last-child")?.textContent),
  };

  const graph = jsonLdGraph(document) || [];
  const webPage = graph.find((node) => node["@type"] === "WebPage");
  const article = graph.find((node) => node["@type"] === "TechArticle");
  const image = graph.find((node) => node["@type"] === "ImageObject");
  const howTo = graph.find((node) => node["@type"] === "HowTo");
  if (webPage) {
    meta.pageName = webPage.name || "";
    meta.pageDescription = webPage.description || "";
  }
  if (article) meta.articleSection = article.articleSection || "";
  if (image) meta.imageCaption = image.caption || "";
  if (howTo) {
    meta.howToName = howTo.name || "";
    meta.howToDescription = howTo.description || "";
  }

  const strings = {};
  for (const el of unitElements(document)) {
    const key = clean(el.innerHTML);
    strings[key] = key;
  }
  const attrs = {};
  for (const value of attributeValues(document)) attrs[value] = value;
  return { meta, strings, attrs };
}

export function setMeta(document, selector, value) {
  const el = document.querySelector(selector);
  if (el && value != null) el.setAttribute("content", value);
}

export function replaceAllMeta(document, selector) {
  document.querySelectorAll(selector).forEach((el) => el.remove());
}

export function addAlternates(document, lang, pageUrl, slug) {
  const canonical = document.querySelector('link[rel="canonical"]');
  if (canonical) canonical.setAttribute("href", pageUrl);

  document.querySelectorAll('link[rel="alternate"][hreflang]').forEach((el) => el.remove());
  let anchor = canonical;
  for (const item of LANGS) {
    const link = document.createElement("link");
    link.setAttribute("rel", "alternate");
    link.setAttribute("hreflang", item.hreflang);
    link.setAttribute("href", `${SITE}${guidePath(item, slug)}`);
    anchor.after(link);
    anchor = link;
  }
  const fallback = document.createElement("link");
  fallback.setAttribute("rel", "alternate");
  fallback.setAttribute("hreflang", "x-default");
  fallback.setAttribute("href", `${SITE}/${slug}/`);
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

export function addLanguageSwitch(document, lang, data, slug) {
  const headActions = document.querySelector(".head-actions");
  if (!headActions) return;
  let langSwitch = document.querySelector(".lang-switch");
  if (!langSwitch) {
    langSwitch = document.createElement("details");
    langSwitch.setAttribute("class", "lang-switch");
    langSwitch.innerHTML = '<summary><span class="lang-code" aria-hidden="true"></span></summary><div class="lang-menu"></div>';
    headActions.prepend(langSwitch);
  }
  const summary = langSwitch.querySelector("summary");
  if (summary) summary.setAttribute("aria-label", LANGUAGE_LABELS[lang.code]);
  const code = langSwitch.querySelector(".lang-code");
  if (code) code.textContent = lang.short;
  const menu = langSwitch.querySelector(".lang-menu");
  if (menu) {
    menu.replaceChildren(
      ...LANGS.map((item) => {
        const link = document.createElement("a");
        link.setAttribute("href", guidePath(item, slug));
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

export function localizeUrls(document, lang) {
  const localize = (value) => {
    if (!value) return value;
    if (value === "/" || value === "/index.html") return lang.path;
    if (value.startsWith("/#")) return `${lang.path}${value.slice(1)}`;
    if (value.startsWith("/index.html#")) return `${lang.path}${value.slice("/index.html".length)}`;
    if (value === "/pureref-alternative.html") return `${lang.path}pureref-alternative.html`;
    if (/^\/(?:3d-pose|reference-board|drawing)\//.test(value)) return `${lang.path}${value.slice(1)}`;
    return value;
  };
  for (const el of document.querySelectorAll("[href], [src], [poster]")) {
    // The language switch already points at each locale's page; localizing
    // again would send every choice to the current language.
    if (el.closest(".lang-switch")) continue;
    for (const attr of ["href", "src", "poster"]) {
      const value = el.getAttribute(attr);
      if (value) el.setAttribute(attr, localize(value));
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
          return [localize(url), ...descriptor].join(" ");
        })
        .join(", ")
    );
  }
}

function rewriteUrlValue(value, lang, slug) {
  if (typeof value !== "string" || !value.startsWith(SITE)) return value;
  if (value.startsWith(`${SITE}/assets/`)) return value;
  if (value === `${SITE}/`) return `${SITE}${lang.path}`;
  if (value.startsWith(`${SITE}/#`)) return `${SITE}${lang.path}${value.slice(SITE.length + 1)}`;
  if (value.startsWith(`${SITE}/${slug}/`)) return `${SITE}${lang.path}${slug}/${value.slice(`${SITE}/${slug}/`.length)}`;
  return value;
}

function rewriteUrlsDeep(value, lang, slug) {
  if (Array.isArray(value)) {
    value.forEach((item) => rewriteUrlsDeep(item, lang, slug));
    return;
  }
  if (!value || typeof value !== "object") return;
  for (const key of Object.keys(value)) {
    if (typeof value[key] === "string") value[key] = rewriteUrlValue(value[key], lang, slug);
    else rewriteUrlsDeep(value[key], lang, slug);
  }
}

function plain(el) {
  return clean(el?.textContent);
}

export function rewriteJsonLd(document, lang, data, slug, pageUrl) {
  const script = document.querySelector('script[type="application/ld+json"]');
  if (!script) return;
  const json = JSON.parse(script.textContent);
  const graph = json["@graph"] || [];
  const webPage = graph.find((node) => node["@type"] === "WebPage");
  const article = graph.find((node) => node["@type"] === "TechArticle");
  const image = graph.find((node) => node["@type"] === "ImageObject");
  const breadcrumb = graph.find((node) => node["@type"] === "BreadcrumbList");
  const howTo = graph.find((node) => node["@type"] === "HowTo");
  const faq = graph.find((node) => node["@type"] === "FAQPage");

  for (const node of graph) {
    rewriteUrlsDeep(node, lang, slug);
    node.inLanguage = lang.hreflang;
    if (node.datePublished) node.datePublished = MODIFIED;
    if (node.dateModified) node.dateModified = MODIFIED;
  }

  if (webPage) {
    webPage.name = data.meta.pageName;
    webPage.description = data.meta.pageDescription;
  }
  if (article) {
    article.headline = plain(document.querySelector("h1"));
    article.description = data.meta.pageDescription;
    article.articleSection = SECTION_LABELS[lang.code];
  }
  if (image && data.meta.imageCaption) image.caption = data.meta.imageCaption;
  if (breadcrumb) {
    const crumbs = [...document.querySelectorAll(".guide-crumbs li")].map(plain);
    const items = breadcrumb.itemListElement || [];
    if (items[0] && crumbs[0]) items[0].name = crumbs[0];
    if (items[1] && crumbs[1]) items[1].name = crumbs[1];
    items.forEach((item, index) => {
      if (index === 1) item.item = pageUrl;
    });
  }
  if (howTo) {
    howTo.name = data.meta.howToName;
    howTo.description = data.meta.howToDescription;
    const steps = [...document.querySelectorAll(".steps .step")]
      .map((step) => ({
        name: plain(step.querySelector(".step-t")),
        text: plain(step.querySelector("p")),
      }))
      .filter((step) => step.name && step.text);
    if (steps.length) {
      howTo.step = steps.map((step, index) => ({
        "@type": "HowToStep",
        position: index + 1,
        name: step.name,
        text: step.text,
      }));
    }
  }
  if (faq) {
    const entries = [...document.querySelectorAll("details")]
      .map((detail) => ({
        q: plain(detail.querySelector("summary")),
        a: plain(detail.querySelector(".faq-a p")),
      }))
      .filter((entry) => entry.q && entry.a);
    if (entries.length >= 3) {
      faq.mainEntity = entries.map((entry) => ({
        "@type": "Question",
        name: entry.q,
        acceptedAnswer: { "@type": "Answer", text: entry.a },
      }));
    } else {
      const index = graph.indexOf(faq);
      if (index >= 0) graph.splice(index, 1);
    }
  }

  json["@graph"] = graph;
  script.textContent = JSON.stringify(json, null, 2);
}

export function buildLocalizedGuide(sourceHtml, slug, lang, data) {
  const { document } = parseHTML(sourceHtml);
  document.documentElement.setAttribute("lang", lang.hreflang);

  const missingStrings = [];
  const missingAttrs = [];
  const units = unitElements(document);
  for (const el of units) {
    const key = clean(el.innerHTML);
    const translated = data.strings[key];
    if (translated == null) missingStrings.push(key);
    else el.innerHTML = translated;
  }
  for (const el of document.querySelectorAll("img[alt], [aria-label], [title]")) {
    if (el.closest(".lang-switch")) continue;
    for (const attr of ["alt", "aria-label", "title"]) {
      const value = clean(el.getAttribute(attr));
      if (!value) continue;
      const translated = data.attrs[value];
      if (translated == null) {
        if (!missingAttrs.includes(value)) missingAttrs.push(value);
      } else {
        el.setAttribute(attr, translated);
      }
    }
  }

  const pageUrl = `${SITE}${guidePath(lang, slug)}`;
  const title = document.querySelector("title");
  if (title) title.textContent = data.meta.title;
  setMeta(document, 'meta[name="description"]', data.meta.description);
  setMeta(document, 'meta[property="og:title"]', data.meta.ogTitle);
  setMeta(document, 'meta[property="og:description"]', data.meta.ogDescription);
  setMeta(document, 'meta[property="og:url"]', pageUrl);
  setMeta(document, 'meta[property="og:locale"]', lang.ogLocale);
  setMeta(document, 'meta[property="og:image:alt"]', data.meta.ogImageAlt);
  setMeta(document, 'meta[property="article:published_time"]', MODIFIED);
  setMeta(document, 'meta[property="article:modified_time"]', MODIFIED);
  setMeta(document, 'meta[property="article:section"]', SECTION_LABELS[lang.code]);
  setMeta(document, 'meta[name="twitter:title"]', data.meta.twitterTitle);
  setMeta(document, 'meta[name="twitter:description"]', data.meta.twitterDescription);
  setMeta(document, 'meta[name="twitter:image:alt"]', data.meta.twitterImageAlt);

  const legalNote = document.querySelector(".foot-legal span:last-child");
  if (legalNote && data.meta.legalNote) legalNote.textContent = data.meta.legalNote;

  addAlternates(document, lang, pageUrl, slug);
  addLanguageSwitch(document, lang, data, slug);
  localizeUrls(document, lang);

  const statsLink = document.querySelector('.foot-cols a[href="/stats/"]');
  if (statsLink) statsLink.textContent = lang.statsLabel;
  const privacyLink = document.querySelector('.foot-cols a[href="/privacy.html"]');
  if (privacyLink) privacyLink.textContent = lang.privacyLabel;

  rewriteJsonLd(document, lang, data, slug, pageUrl);

  return {
    html: `${document.toString().replace(/\n+$/, "")}\n`,
    missingStrings,
    missingAttrs,
  };
}

export function loadLocale(slug, code) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, "i18n", "guides", slug, `${code}.json`), "utf8"));
}
