// Rebuilds the public, aggregate statistics for tailref.github.io.
// Runs daily in GitHub Actions (.github/workflows/update-stats.yml).
//
// Sources:
//   - GitHub Releases API: file download events per asset (public data)
//   - GoatCounter API: aggregate pageviews and download-click events
//   - data/itch.json: optional manual itch.io numbers supplied by the developer
//
// The GoatCounter token only needs the "Read statistics" permission and lives
// in the GOATCOUNTER_TOKEN Actions secret. It is never written to the site.
// Nothing here identifies a visitor: no IPs, no user agents, no session ids.

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { existsSync } from "node:fs";

const REPO = "Roxsmb/tailref";
const SITE = "https://tailref.github.io";
const GC_HOST = "https://tailref.goatcounter.com";
const GC_TOKEN = process.env.GOATCOUNTER_TOKEN || "";
const GITHUB_TOKEN = process.env.GITHUB_TOKEN || "";
const UA = "tailref-stats/1.0 (+https://tailref.github.io/stats/)";
const WINDOW_DAYS = 30;
const HISTORY_DAYS = 365;

const OUT = new URL("../stats/stats.json", import.meta.url);
const ITCH = new URL("../data/itch.json", import.meta.url);

const today = new Date().toISOString().slice(0, 10);
const daysAgo = (days) =>
  new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);

const round = (value, digits = 0) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

function classifyAsset(name) {
  const lower = name.toLowerCase();
  if (/\.(exe|msi)$/.test(lower)) return "windows";
  if (/\.(dmg|pkg)$/.test(lower)) return "macos";
  if (/\.(appimage|deb|rpm|tar\.gz|flatpak)$/.test(lower)) return "linux";
  if (/\.(zip|7z)$/.test(lower)) return "archive";
  return "other";
}

function isBinaryAsset(name) {
  return /\.(exe|msi|dmg|pkg|appimage|deb|rpm|zip|7z|flatpak)$/i.test(name);
}

async function fetchJson(url, headers = {}) {
  const response = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": UA, ...headers },
  });
  if (!response.ok) {
    let detail = "";
    try {
      detail = (await response.text()).replace(/\s+/g, " ").slice(0, 300);
    } catch (_) {
      /* response body is optional */
    }
    throw new Error(`${url} -> ${response.status}${detail ? `: ${detail}` : ""}`);
  }
  return response.json();
}

/* ------------------------------------------------------------------ GitHub */

async function collectGitHub() {
  const headers = GITHUB_TOKEN ? { Authorization: `Bearer ${GITHUB_TOKEN}` } : {};
  const releases = await fetchJson(
    `https://api.github.com/repos/${REPO}/releases?per_page=100`,
    { ...headers, Accept: "application/vnd.github+json" }
  );

  const result = {
    repo: REPO,
    releases: [],
    total: 0,
    allFiles: 0,
    byPlatform: { windows: 0, macos: 0, linux: 0, archive: 0, other: 0 },
    byAsset: {},
    latest: null,
    generated: new Date().toISOString(),
  };

  for (const release of releases) {
    if (release.draft) continue;
    const assets = (release.assets || []).map((asset) => ({
      name: asset.name,
      downloads: asset.download_count || 0,
      binary: isBinaryAsset(asset.name),
      platform: classifyAsset(asset.name),
    }));

    const binary = assets.filter((asset) => asset.binary);
    const downloads = binary.reduce((sum, asset) => sum + asset.downloads, 0);

    for (const asset of assets) {
      result.allFiles += asset.downloads;
      result.byAsset[asset.name] = (result.byAsset[asset.name] || 0) + asset.downloads;
    }
    for (const asset of binary) {
      result.byPlatform[asset.platform] += asset.downloads;
    }
    result.total += downloads;
    result.releases.push({
      tag: release.tag_name,
      name: release.name || release.tag_name,
      date: (release.published_at || release.created_at || "").slice(0, 10),
      url: release.html_url,
      downloads,
      assets: binary.map(({ name, downloads: count }) => ({ name, downloads: count })),
    });
  }

  result.releases.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  result.latest = result.releases[0]?.tag || null;
  return result;
}

/* ------------------------------------------------------------ GoatCounter */

async function gcGet(path, params = {}) {
  const url = new URL(`${GC_HOST}/api/v0${path}`);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) url.searchParams.set(key, value);
  }
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      return await fetchJson(url.toString(), {
        Authorization: `Bearer ${GC_TOKEN}`,
        "User-Agent": UA,
      });
    } catch (error) {
      const status = Number(/-> (\d{3})/.exec(error.message)?.[1]);
      const retryable = [404, 429, 500, 502, 503, 504].includes(status);
      if (attempt === 3 || !retryable) throw error;
      console.warn(`GoatCounter ${path} returned ${status}; retrying (${attempt}/3)`);
      await sleep(1500 * attempt);
    }
  }
  throw new Error(`GoatCounter ${path} failed`);
}

const isDownloadEvent = (path) => /^\/?download\//.test(path);
const isOutboundEvent = (path) => /^\/?outbound\//.test(path);
const isDemoEvent = (path) => /^\/?demo\//.test(path) || /itch/i.test(path) && /event/i.test(path);

async function collectGoatCounter() {
  if (!GC_TOKEN) {
    console.warn("GOATCOUNTER_TOKEN is not set; keeping the previous site block");
    return null;
  }

  // WINDOW_DAYS is inclusive, so the first day is 29 days before today.
  const start = daysAgo(WINDOW_DAYS - 1);
  const end = today;
  const apiStart = `${start}T00:00:00Z`;
  const apiEnd = `${end}T23:59:59Z`;
  const [total, hits] = await Promise.all([
    gcGet("/stats/total", { start: apiStart, end: apiEnd }),
    gcGet("/stats/hits", { start: apiStart, end: apiEnd, limit: 100 }),
  ]);

  const pathList = Array.isArray(hits.hits) ? hits.hits : [];
  const top = pathList
    .map((hit) => ({
      path: String(hit.path || ""),
      count: Number(hit.count) || 0,
      event: Boolean(hit.event),
    }))
    .filter((hit) => hit.path && hit.count > 0)
    .sort((a, b) => b.count - a.count);

  const downloadPaths = top.filter((hit) => hit.event && isDownloadEvent(hit.path));
  const outboundPaths = top.filter((hit) => hit.event && isOutboundEvent(hit.path));
  const demoPaths = top.filter((hit) => hit.event && isDemoEvent(hit.path));

  const downloadTotal = downloadPaths.reduce((sum, hit) => sum + hit.count, 0);
  const outboundTotal = outboundPaths.reduce((sum, hit) => sum + hit.count, 0);
  const demoTotal = demoPaths.reduce((sum, hit) => sum + hit.count, 0);

  const events = Number(total.total_events) || 0;
  const views = Math.max(0, (Number(total.total) || 0) - events);

  // Daily series: visits plus download-button events only. Outbound and demo
  // events are not download clicks and must not inflate the chart.
  const daily = new Map();
  for (const hit of pathList) {
    for (const stat of hit.stats || []) {
      if (!stat.day) continue;
      const day = String(stat.day).slice(0, 10);
      const bucket = daily.get(day) || { date: day, views: 0, clicks: 0 };
      if (!hit.event) bucket.views += Number(stat.daily) || 0;
      else if (isDownloadEvent(hit.path)) bucket.clicks += Number(stat.daily) || 0;
      daily.set(day, bucket);
    }
  }

  // The API may return a day or two outside the requested window because of
  // timezone boundaries; keep the chart and the totals on the same dates.
  const series = [...daily.values()]
    .filter((entry) => entry.date >= start && entry.date <= end)
    .sort((a, b) => a.date.localeCompare(b.date));

  return {
    days: WINDOW_DAYS,
    start,
    end,
    pageviews: views,
    events,
    downloads: {
      total: downloadTotal,
      byKey: Object.fromEntries(
        downloadPaths.map((hit) => [hit.path.replace(/^\/?download\//, ""), hit.count])
      ),
      byPlatform: summarizePlatforms(downloadPaths),
    },
    outbound: {
      total: outboundTotal,
      byKey: Object.fromEntries(
        outboundPaths.map((hit) => [hit.path.replace(/^\/?outbound\//, ""), hit.count])
      ),
    },
    demo: {
      total: demoTotal,
      byKey: Object.fromEntries(
        demoPaths.map((hit) => [hit.path.replace(/^\/?demo\//, ""), hit.count])
      ),
    },
    daily: series,
    top: top.slice(0, 15),
  };
}

function summarizePlatforms(downloadPaths) {
  const buckets = { windows: 0, macos: 0, linux: 0, other: 0 };
  for (const hit of downloadPaths) {
    const key = hit.path.toLowerCase();
    if (/windows|\.exe/.test(key)) buckets.windows += hit.count;
    else if (/macos|\.dmg/.test(key)) buckets.macos += hit.count;
    else if (/linux|appimage|\.deb|\.rpm/.test(key)) buckets.linux += hit.count;
    else buckets.other += hit.count;
  }
  return buckets;
}

/* ------------------------------------------------------------------- itch */

async function collectItch() {
  try {
    const raw = await readFile(ITCH, "utf8");
    const data = JSON.parse(raw);
    return {
      updated: data.updated || null,
      source: data.source || "developer",
      downloads: Number.isFinite(data.downloads) ? data.downloads : null,
      views: Number.isFinite(data.views) ? data.views : null,
      browserPlays: Number.isFinite(data.browserPlays) ? data.browserPlays : null,
      note: data.note || null,
    };
  } catch {
    return { updated: null, source: "developer", downloads: null, views: null, browserPlays: null, note: null };
  }
}

/* ---------------------------------------------------------------- history */

async function loadHistory() {
  try {
    const previous = JSON.parse(await readFile(OUT, "utf8"));
    return Array.isArray(previous.history) ? previous.history : [];
  } catch {
    return [];
  }
}

function mergeHistory(history, snapshot) {
  const byDate = new Map(history.map((entry) => [entry.date, entry]));
  byDate.set(snapshot.date, snapshot);
  return [...byDate.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-HISTORY_DAYS);
}

/* ------------------------------------------------------------------- main */

const [github, site, itch] = await Promise.all([
  collectGitHub(),
  collectGoatCounter().catch((error) => {
    console.warn(`GoatCounter failed; keeping the previous site block: ${error.message}`);
    return null;
  }),
  collectItch(),
]);

let previousSite = null;
let history = [];
try {
  const previous = JSON.parse(await readFile(OUT, "utf8"));
  previousSite = previous.site || null;
  history = Array.isArray(previous.history) ? previous.history : [];
} catch {
  /* first run */
}

const siteBlock = site || previousSite || {
  days: WINDOW_DAYS,
  start: daysAgo(WINDOW_DAYS - 1),
  end: today,
  pageviews: 0,
  events: 0,
  downloads: { total: 0, byKey: {}, byPlatform: { windows: 0, macos: 0, linux: 0, other: 0 } },
  outbound: { total: 0, byKey: {} },
  demo: { total: 0, byKey: {} },
  daily: [],
  top: [],
};

const snapshot = {
  date: today,
  github: github.total,
  views: siteBlock.pageviews || 0,
  clicks: siteBlock.downloads?.total || 0,
};
history = mergeHistory(history, snapshot);

const output = {
  generated: new Date().toISOString(),
  github,
  site: siteBlock,
  itch,
  history,
  meta: {
    repo: REPO,
    site: SITE,
    windowDays: WINDOW_DAYS,
    note:
      "GitHub numbers are file download events, not unique people. Site numbers are aggregate, cookieless visits and download-button clicks.",
  },
};

await mkdir(new URL("../stats/", import.meta.url), { recursive: true });
const serialized = `${JSON.stringify(output, null, 2)}\n`;
const previousRaw = existsSync(OUT) ? await readFile(OUT, "utf8") : "";
if (serialized === previousRaw) {
  console.log("stats.json is already current");
} else {
  await writeFile(OUT, serialized);
  console.log(
    `stats.json updated: GitHub ${github.total} binary downloads, ${siteBlock.pageviews} site visits, ${siteBlock.downloads.total} download clicks`
  );
}
