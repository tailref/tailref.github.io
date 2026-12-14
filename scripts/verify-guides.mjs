// Verifies translated guide data against the English source.
//   node scripts/verify-guides.mjs                 # all locales
//   node scripts/verify-guides.mjs --locale tr     # one locale
//   node scripts/verify-guides.mjs --slug 3d-pose  # one guide
//
// Errors mean the build would mix languages or break markup. Warnings are
// review notes (identical short labels, for example).

import fs from "node:fs";
import path from "node:path";
import { ROOT, GUIDE_SLUGS, LANGS } from "./guide-lib.mjs";

const args = process.argv.slice(2);
const onlyLocale = args.includes("--locale") ? args[args.indexOf("--locale") + 1] : null;
const onlySlug = args.includes("--slug") ? args[args.indexOf("--slug") + 1] : null;

const tagPatterns = [/<a\b/gi, /<strong\b/gi, /<em\b/gi, /<code\b/gi, /<span\b/gi, /<b\b/gi, /<i\b/gi, /<br\b/gi, /<li\b/gi, /<kbd\b/gi, /<sup\b/gi, /<sub\b/gi];
const hrefPattern = /href="([^"]*)"/g;
const classPattern = /class="([^"]*)"/g;
const count = (value, pattern) => (value.match(pattern) || []).length;
const letters = (value) => /[\p{L}]/u.test(value);
const plain = (value) => value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const VOID_TAGS = new Set(["br", "img", "hr", "meta", "link", "input", "source", "wbr"]);
function balanced(value) {
  const stack = [];
  for (const match of value.matchAll(/<\/?([a-zA-Z][\w-]*)\b[^>]*>/g)) {
    const name = match[1].toLowerCase();
    if (VOID_TAGS.has(name)) continue;
    if (match[0][1] === "/") {
      if (stack.pop() !== name) return false;
    } else {
      stack.push(name);
    }
  }
  return stack.length === 0;
}

let errors = 0;
let warnings = 0;
const fail = (message) => {
  errors += 1;
  console.log(`ERROR ${message}`);
};
const warn = (message) => {
  warnings += 1;
  console.log(`warn  ${message}`);
};

for (const slug of GUIDE_SLUGS) {
  if (onlySlug && slug !== onlySlug) continue;
  const source = JSON.parse(fs.readFileSync(path.join(ROOT, "i18n", "guides", slug, "en.json"), "utf8"));
  const sourceKeys = Object.keys(source.strings);
  const sourceAttrKeys = Object.keys(source.attrs);

  for (const lang of LANGS) {
    if (lang.code === "en") continue;
    if (onlyLocale && lang.code !== onlyLocale) continue;
    const file = path.join(ROOT, "i18n", "guides", slug, `${lang.code}.json`);
    if (!fs.existsSync(file)) {
      fail(`${slug} ${lang.code}: file missing`);
      continue;
    }
    let data;
    try {
      data = JSON.parse(fs.readFileSync(file, "utf8"));
    } catch (error) {
      fail(`${slug} ${lang.code}: invalid JSON (${error.message})`);
      continue;
    }

    for (const key of ["title", "description", "ogTitle", "ogDescription", "ogImageAlt", "twitterTitle", "twitterDescription", "twitterImageAlt", "pageName", "pageDescription", "imageCaption", "howToName", "howToDescription", "legalNote"]) {
      if (!data.meta || typeof data.meta[key] !== "string" || !data.meta[key].trim()) {
        fail(`${slug} ${lang.code}: meta.${key} missing`);
      }
    }

    const translatedKeys = Object.keys(data.strings || {});
    const translatedAttrs = Object.keys(data.attrs || {});
    for (const key of sourceKeys) {
      if (!(key in (data.strings || {}))) fail(`${slug} ${lang.code}: missing string key ${JSON.stringify(key.slice(0, 80))}`);
    }
    for (const key of translatedKeys) {
      if (!(key in source.strings)) fail(`${slug} ${lang.code}: extra string key ${JSON.stringify(key.slice(0, 80))}`);
    }
    for (const key of sourceAttrKeys) {
      if (!(key in (data.attrs || {}))) fail(`${slug} ${lang.code}: missing attribute ${JSON.stringify(key.slice(0, 80))}`);
    }
    for (const key of translatedAttrs) {
      if (!(key in source.attrs)) fail(`${slug} ${lang.code}: extra attribute ${JSON.stringify(key.slice(0, 80))}`);
    }

    for (const [key, value] of Object.entries(data.strings || {})) {
      if (typeof value !== "string" || !value.trim()) {
        fail(`${slug} ${lang.code}: empty translation for ${JSON.stringify(key.slice(0, 80))}`);
        continue;
      }
      if (!balanced(value)) {
        fail(`${slug} ${lang.code}: unbalanced tags for ${JSON.stringify(key.slice(0, 70))}`);
      }
      for (const pattern of tagPatterns) {
        if (count(key, pattern) !== count(value, pattern)) {
          fail(`${slug} ${lang.code}: tag count differs (${pattern}) for ${JSON.stringify(key.slice(0, 70))}`);
        }
      }
      const sourceHrefs = [...key.matchAll(hrefPattern)].map((m) => m[1]).sort();
      const targetHrefs = [...value.matchAll(hrefPattern)].map((m) => m[1]).sort();
      if (JSON.stringify(sourceHrefs) !== JSON.stringify(targetHrefs)) {
        fail(`${slug} ${lang.code}: href changed for ${JSON.stringify(key.slice(0, 70))}`);
      }
      const sourceClasses = [...key.matchAll(classPattern)].map((m) => m[1]).sort();
      const targetClasses = [...value.matchAll(classPattern)].map((m) => m[1]).sort();
      if (JSON.stringify(sourceClasses) !== JSON.stringify(targetClasses)) {
        fail(`${slug} ${lang.code}: class changed for ${JSON.stringify(key.slice(0, 70))}`);
      }
      if (/\{\{\s*X\s*\d+\s*\}\}|@@\s*SEP\s*@@/.test(value)) {
        fail(`${slug} ${lang.code}: placeholder leaked for ${JSON.stringify(key.slice(0, 70))}`);
      }
      if (letters(key) && plain(key).length > 40 && plain(key) === plain(value)) {
        warn(`${slug} ${lang.code}: long string still English: ${JSON.stringify(plain(key).slice(0, 70))}`);
      }
    }

    for (const [key, value] of Object.entries(data.attrs || {})) {
      if (typeof value !== "string" || !value.trim()) {
        fail(`${slug} ${lang.code}: empty attribute for ${JSON.stringify(key.slice(0, 80))}`);
        continue;
      }
      if (letters(key) && key.length > 30 && key === value) {
        warn(`${slug} ${lang.code}: long attribute still English: ${JSON.stringify(key.slice(0, 70))}`);
      }
    }

    for (const key of ["title", "description", "ogDescription", "twitterDescription", "pageDescription", "howToName", "howToDescription", "legalNote"]) {
      if (/\{\{\s*X\s*\d+\s*\}\}|@@\s*SEP\s*@@/.test(data.meta[key] || "")) {
        fail(`${slug} ${lang.code}: placeholder leaked in meta.${key}`);
      }
      if (letters(source.meta[key]) && source.meta[key].length > 30 && data.meta[key] === source.meta[key]) {
        warn(`${slug} ${lang.code}: meta.${key} still English`);
      }
    }
  }
}

console.log(`\n${errors} error(s), ${warnings} warning(s)`);
process.exit(errors ? 1 : 0);
