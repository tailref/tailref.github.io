# TailRef website translation brief

You are translating the TailRef Studio marketing homepage into one language.
The result must read like it was written by a professional copywriter for that
market, not like machine translation. Preserve the product's voice: calm,
precise, friendly, no hype, no exclamation marks.

## Files

- Source units: `i18n/en-units-debug.json` — 146 objects with `tag`, `cls`,
  `inner` (English HTML), `text` (plain English).
- English strings and metadata: `i18n/en.json`.
- App terms already used by the desktop app (authoritative for terminology):
  `C:\Users\namel\OneDrive\Belgeler\Varsayılan Proje\Tailref_New\locales\*.json`
  (use the file for your language when it exists).
- Write your result to the exact path you were given, as UTF-8 JSON.

## Output shape

```json
{
  "meta": {
    "title": "...",
    "description": "...",
    "ogTitle": "...",
    "ogDescription": "...",
    "twitterTitle": "...",
    "twitterDescription": "...",
    "ogImageAlt": "...",
    "twitterImageAlt": "...",
    "siteDescription": "...",
    "orgDescription": "...",
    "schemaDescription": "...",
    "schemaSubCategory": "...",
    "schemaKeywords": "...",
    "featureList": ["...", "...", "...", "...", "...", "...", "..."]
  },
  "ui": {
    "menu": "...",
    "mainNav": "...",
    "sourceCode": "...",
    "supportLabel": "...",
    "languageLabel": "Language: <your language name>",
    "downloadWindows": "...",
    "downloadMacos": "...",
    "downloadLinux": "...",
    "windows": "Windows",
    "macos": "macOS",
    "linux": "Linux",
    "osHint": "... {os} ..."
  },
  "units": ["...", "..."]
}
```

- `units` MUST contain exactly 146 strings, in the same order as
  `en-units-debug.json`. Each string replaces the English `inner` HTML.
- `ui.osHint` must contain the literal placeholder `{os}`.
- `ui.windows`, `ui.macos`, `ui.linux` are displayed after "Your system:"; use
  the normal platform names in your language (Windows/macOS/Linux usually stay).
- `meta.featureList` MUST contain exactly 7 strings (translate the English list).
- `meta.title` is a browser/SEO title, roughly 45–65 characters. Include the
  strongest local search phrase (for example the local term for "reference
  board", "image viewer for artists", or "PureRef alternative") plus
  "TailRef Studio". Do not keyword-stuff.
- `meta.description` is 120–160 characters, natural, mentions free/open source
  and Windows/macOS/Linux.
- `meta.og*` and `meta.twitter*` are close variants of the title/description
  for social previews. They may be shorter.
- `meta.siteDescription` is the WebSite schema description (one sentence).
- `meta.orgDescription` is the Organization schema description (one sentence).
- `meta.schemaDescription` is one or two sentences about the app.
- `meta.schemaSubCategory` is a short noun phrase, e.g. "reference board,
  drawing and 3D posing app for artists".
- `meta.schemaKeywords` is a comma-separated list of 6–10 local search terms.

## HTML rules (critical)

- Translate only human-readable text. Keep every HTML tag, attribute, class,
  `href`, `src`, `data-*`, `id`, `width`, `height`, `aria-hidden` and entity
  exactly as it is.
- Keep inline elements such as `<a>`, `<strong>`, `<em>`, `<code>`, `<span>`
  in the same place and with the same attributes. You may move the surrounding
  words, but never drop a link or a `<span class="sr-only">`.
- Keep product names: TailRef, TailRef Studio, Windows, macOS, Linux, GitHub,
  itch.io, Photoshop, ArtStation, Pinterest, PureRef, GPL-3.0, AppImage, deb,
  rpm, PNG, JPEG, WebP, AVIF, BMP, ICO, PDF, FBX, GLTF, GLB, OBJ, WebGL.
- Keep file names and technical tokens unchanged: `.tail`, `.abr`,
  `Windows-TailRef-...`, `SHA-256`, version numbers, sizes such as `121 MB`.
- Keep the arrow entity/character in "Download TailRef →".
- Do not add or remove list items, headings or buttons.
- Use typographic punctuation natural to your language (e.g. « » in French,
  „ “ in German, 、。 in Japanese/Chinese) inside text. Do not change HTML.
- The footer unit contains `<span id="year">2026</span>` — preserve it.
- News post titles are links to English pages; translate the visible title, but
  the link destination and `href` stay unchanged.

## Terminology

Use the same terms as the app locale file for: reference board, reference,
canvas, ink, brush, layer, mask, blend mode, mannequin, pose, render, palette,
board, workspace, project. If the app has no term, choose the term artists in
that market actually search for.

- "reference board" is the core category. In some markets the common English
  term is used; use what people search for.
- "mannequin" means the built-in 3D posing figure.
- "block a pose" means roughing in a pose quickly.
- "ink engine" is the pressure-sensitive drawing engine.

## Quality bar

- No English left in body copy, except product names and technical tokens.
- No literal idioms: "everything in one project", "no more alt-tabbing",
  "phone home", "built in the open" must sound natural.
- Keep headings short enough for the layout (the German/French/Russian titles
  may be a little longer, that is fine).
- Match the polite register used on professional software sites. In Japanese,
  use です・ます; in Korean, 합니다체; in Chinese, concise simplified Chinese.

## Validate before finishing

Run a quick check in Node (adjust the path):

```js
const d = require("./i18n/xx.json");
console.log(d.units.length); // must print 146
console.log(new Set(d.units).size); // should be close to 146
```

If a unit is identical to English only because it is a proper noun or code,
that is fine. Do not leave whole sentences in English.
