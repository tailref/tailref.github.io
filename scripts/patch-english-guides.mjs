// One-time structural patch for the three hand-authored English guides:
// add the language switch and the full hreflang set. Safe to re-run.
//   node scripts/patch-english-guides.mjs

import fs from "node:fs";
import path from "node:path";
import { ROOT, SITE, LANGS } from "./guide-lib.mjs";

const esc = (value) =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

for (const slug of ["3d-pose", "reference-board", "drawing"]) {
  const file = path.join(ROOT, slug, "index.html");
  let html = fs.readFileSync(file, "utf8");
  const pageUrl = `${SITE}/${slug}/`;

  const alternates = [
    `  <link rel="canonical" href="${pageUrl}">`,
    ...LANGS.map((lang) => `  <link rel="alternate" hreflang="${lang.hreflang}" href="${SITE}${lang.path}${slug}/">`),
    `  <link rel="alternate" hreflang="x-default" href="${pageUrl}">`,
  ].join("\n");

  const oldAlternates = [
    `<link rel="canonical" href="https://tailref.github.io/${slug}/">`,
    `<link href="https://tailref.github.io/${slug}/" hreflang="en" rel="alternate">`,
    `<link href="https://tailref.github.io/${slug}/" hreflang="x-default" rel="alternate">`,
  ].join("\n");
  if (html.includes(oldAlternates)) html = html.replace(oldAlternates, alternates);

  if (!html.includes('class="lang-switch"')) {
    const menu = LANGS.map((lang) => {
      const current = lang.code === "en" ? ' aria-current="true"' : "";
      return `          <a${current} data-lang="${lang.code}" lang="${lang.hreflang}" hreflang="${lang.hreflang}" href="${SITE}${lang.path}${slug}/">${esc(lang.name)}</a>`;
    }).join("\n");
    const switcher = `      <details class="lang-switch">
        <summary aria-label="Language: English"><span class="lang-code" aria-hidden="true">EN</span></summary>
        <div class="lang-menu">
${menu}
        </div>
      </details>
`;
    html = html.replace('    <div class="head-actions">\n', `    <div class="head-actions">\n${switcher}`);
  }

  if (!html.includes('property="og:locale:alternate"')) {
    const og = LANGS.filter((lang) => lang.code !== "en")
      .map((lang) => `  <meta property="og:locale:alternate" content="${lang.ogLocale}">`)
      .join("\n");
    html = html.replace(
      '<meta property="og:locale" content="en_US">\n',
      `<meta property="og:locale" content="en_US">\n${og}\n`
    );
  }

  fs.writeFileSync(file, html);
  console.log(`patched ${slug}`);
}
