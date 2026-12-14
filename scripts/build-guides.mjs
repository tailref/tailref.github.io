// Builds the localized field guides from each English guide page and
// i18n/guides/<slug>/<locale>.json.
//
// Run with: node scripts/build-guides.mjs
// The English guide pages are hand-authored and never overwritten here.
// A missing translation falls back to English and is reported; the verification
// step fails if any translated page still contains untranslated units.

import fs from "node:fs";
import path from "node:path";
import {
  ROOT,
  GUIDE_SLUGS,
  LANGS,
  buildLocalizedGuide,
} from "./guide-lib.mjs";

for (const slug of GUIDE_SLUGS) {
  const source = fs.readFileSync(path.join(ROOT, slug, "index.html"), "utf8");
  for (const lang of LANGS) {
    if (lang.code === "en") continue;
    const dataFile = path.join(ROOT, "i18n", "guides", slug, `${lang.code}.json`);
    if (!fs.existsSync(dataFile)) {
      console.warn(`skip ${slug} ${lang.code}: ${path.relative(ROOT, dataFile)} not found`);
      continue;
    }
    const data = JSON.parse(fs.readFileSync(dataFile, "utf8"));
    const { html, missingStrings, missingAttrs } = buildLocalizedGuide(source, slug, lang, data);
    const outDir = path.join(ROOT, lang.path.replace(/^\/|\/$/g, ""), slug);
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, "index.html"), html);
    const suffix = missingStrings.length || missingAttrs.length
      ? ` (${missingStrings.length} strings, ${missingAttrs.length} attributes kept in English)`
      : "";
    console.log(`built ${slug.padEnd(15)} ${lang.code.padEnd(5)} -> ${path.relative(ROOT, path.join(outDir, "index.html"))}${suffix}`);
  }
}
