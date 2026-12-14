// Writes i18n/guides/<slug>/en.json, the translation source for the three
// field guides. Re-run after editing an English guide:
//   node scripts/extract-guides.mjs
// Existing locale files are not touched; use scripts/verify-guides.mjs to see
// which keys are new or missing.

import fs from "node:fs";
import path from "node:path";
import { parseHTML } from "linkedom";
import { ROOT, GUIDE_SLUGS, extractSource } from "./guide-lib.mjs";

for (const slug of GUIDE_SLUGS) {
  const html = fs.readFileSync(path.join(ROOT, slug, "index.html"), "utf8");
  const { document } = parseHTML(html);
  const source = extractSource(document);
  const outDir = path.join(ROOT, "i18n", "guides", slug);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "en.json"), `${JSON.stringify(source, null, 2)}\n`);
  console.log(
    `${slug}: ${Object.keys(source.strings).length} strings, ${Object.keys(source.attrs).length} attributes -> i18n/guides/${slug}/en.json`
  );
}
