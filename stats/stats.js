/* Public statistics renderer. Reads only the aggregate stats.json that the
   GitHub Action generates; no tokens or visitor-level data reach the browser. */

(() => {
  "use strict";

  const number = new Intl.NumberFormat("en-GB");
  const dateLong = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const dateShort = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

  const $ = (id) => document.getElementById(id);
  const setText = (id, value) => {
    const el = $(id);
    if (el) el.textContent = value;
  };

  function parseDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  function lastNDays(days, endValue) {
    const out = [];
    const end = parseDate(endValue);
    const anchor = end
      ? new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()))
      : new Date();
    if (!end) anchor.setUTCHours(0, 0, 0, 0);
    for (let index = days - 1; index >= 0; index -= 1) {
      const date = new Date(anchor.getTime() - index * 86400000);
      out.push(date.toISOString().slice(0, 10));
    }
    return out;
  }

  function renderChart(series, endValue, windowDays) {
    const wrap = $("chart");
    if (!wrap) return;

    const data = new Map((series || []).map((entry) => [String(entry.date).slice(0, 10), entry]));
    const days = lastNDays(Number(windowDays) || 30, endValue);
    const points = days.map((date) => ({
      date,
      views: Number(data.get(date)?.views) || 0,
      clicks: Number(data.get(date)?.clicks) || 0,
    }));

    if (!points.some((point) => point.views || point.clicks)) {
      wrap.innerHTML = '<p class="chart-empty">No visits or download clicks in the last 30 days.</p>';
      return;
    }

    const NS = "http://www.w3.org/2000/svg";
    const width = 720;
    const height = 210;
    const pad = { top: 12, right: 10, bottom: 28, left: 44 };
    const innerW = width - pad.left - pad.right;
    const innerH = height - pad.top - pad.bottom;
    const max = Math.max(1, ...points.map((point) => Math.max(point.views, point.clicks)));

    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.setAttribute("class", "chart-svg");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", `Daily site visits and download clicks, ${dateShort.format(new Date(`${points[0].date}T00:00:00Z`))} to ${dateShort.format(new Date(`${points[points.length - 1].date}T00:00:00Z`))}`);

    const gridCount = 4;
    for (let index = 0; index <= gridCount; index += 1) {
      const value = (max / gridCount) * index;
      const y = pad.top + innerH - (value / max) * innerH;

      const line = document.createElementNS(NS, "line");
      line.setAttribute("x1", String(pad.left));
      line.setAttribute("x2", String(width - pad.right));
      line.setAttribute("y1", String(y));
      line.setAttribute("y2", String(y));
      line.setAttribute("stroke", "#ded8cc");
      line.setAttribute("stroke-width", "1");
      svg.appendChild(line);

      const label = document.createElementNS(NS, "text");
      label.setAttribute("x", String(pad.left - 8));
      label.setAttribute("y", String(y + 3.5));
      label.setAttribute("text-anchor", "end");
      label.textContent = number.format(Math.round(value));
      svg.appendChild(label);
    }

    const slot = innerW / points.length;
    const barWidth = Math.max(3, Math.min(10, slot / 2.8));

    points.forEach((point, index) => {
      const center = pad.left + slot * index + slot / 2;

      const viewsHeight = (point.views / max) * innerH;
      const viewsBar = document.createElementNS(NS, "rect");
      viewsBar.setAttribute("x", String(center - barWidth - 1));
      viewsBar.setAttribute("y", String(pad.top + innerH - viewsHeight));
      viewsBar.setAttribute("width", String(barWidth));
      viewsBar.setAttribute("height", String(Math.max(viewsHeight, point.views ? 2 : 0)));
      viewsBar.setAttribute("rx", "2");
      viewsBar.setAttribute("fill", "#1d4f9c");
      svg.appendChild(viewsBar);

      const clicksHeight = (point.clicks / max) * innerH;
      const clicksBar = document.createElementNS(NS, "rect");
      clicksBar.setAttribute("x", String(center + 1));
      clicksBar.setAttribute("y", String(pad.top + innerH - clicksHeight));
      clicksBar.setAttribute("width", String(barWidth));
      clicksBar.setAttribute("height", String(Math.max(clicksHeight, point.clicks ? 2 : 0)));
      clicksBar.setAttribute("rx", "2");
      clicksBar.setAttribute("fill", "#a4472f");
      svg.appendChild(clicksBar);

      const title = document.createElementNS(NS, "title");
      title.textContent = `${dateShort.format(new Date(`${point.date}T00:00:00Z`))}: ${number.format(point.views)} visits, ${number.format(point.clicks)} download clicks`;
      const group = document.createElementNS(NS, "g");
      group.appendChild(title);
      group.appendChild(viewsBar);
      group.appendChild(clicksBar);
      svg.appendChild(group);

      // Skip a weekly tick when it would sit next to the final date label.
      if (index === points.length - 1 || (index % 7 === 0 && points.length - 1 - index >= 4)) {
        const label = document.createElementNS(NS, "text");
        label.setAttribute("x", String(center));
        label.setAttribute("y", String(height - 8));
        label.setAttribute("text-anchor", "middle");
        label.textContent = dateShort.format(new Date(`${point.date}T00:00:00Z`));
        svg.appendChild(label);
      }
    });

    wrap.replaceChildren(svg);
  }

  const PLATFORM_LABELS = {
    windows: "Windows",
    macos: "macOS",
    linux: "Linux",
    archive: "Archives",
    other: "Other",
  };

  function renderPlatforms(byPlatform) {
    const wrap = $("platforms");
    if (!wrap) return;

    const entries = Object.entries(byPlatform || {})
      .map(([key, value]) => ({ key, value: Number(value) || 0 }))
      .filter((entry) => entry.value > 0)
      .sort((a, b) => b.value - a.value);

    if (!entries.length) {
      wrap.innerHTML = '<p class="chart-empty">No downloads recorded yet.</p>';
      return;
    }

    const total = entries.reduce((sum, entry) => sum + entry.value, 0);
    const max = Math.max(...entries.map((entry) => entry.value));
    wrap.replaceChildren(
      ...entries.map((entry) => {
        const row = document.createElement("div");
        row.className = "platform-row";

        const name = document.createElement("span");
        name.className = "platform-name";
        name.textContent = PLATFORM_LABELS[entry.key] || entry.key;

        const bar = document.createElement("span");
        bar.className = "platform-bar";
        const fill = document.createElement("span");
        fill.style.width = `${Math.max(2, Math.round((entry.value / max) * 100))}%`;
        bar.appendChild(fill);

        const count = document.createElement("span");
        count.className = "platform-count";
        count.textContent = `${number.format(entry.value)} · ${Math.round((entry.value / total) * 100)}%`;

        row.append(name, bar, count);
        return row;
      })
    );
  }

  function renderReleases(releases) {
    const body = $("releases");
    if (!body) return;

    const rows = (releases || []).slice(0, 7);
    if (!rows.length) {
      body.innerHTML = '<tr><td colspan="4" class="chart-empty">No releases found.</td></tr>';
      return;
    }

    body.replaceChildren(
      ...rows.map((release) => {
        const tr = document.createElement("tr");

        const version = document.createElement("td");
        const versionText = document.createElement("strong");
        versionText.textContent = release.tag || release.name;
        version.appendChild(versionText);

        const date = document.createElement("td");
        const parsed = parseDate(release.date);
        date.textContent = parsed ? dateLong.format(parsed) : "—";

        const downloads = document.createElement("td");
        downloads.className = "num";
        downloads.textContent = number.format(Number(release.downloads) || 0);

        const linkCell = document.createElement("td");
        if (release.url) {
          const link = document.createElement("a");
          link.href = release.url;
          link.rel = "noopener";
          link.textContent = "Notes";
          linkCell.appendChild(link);
        }

        tr.append(version, date, downloads, linkCell);
        return tr;
      })
    );
  }

  function renderItch(itch, demo) {
    const card = $("itch-card");
    if (!card) return;

    const downloads = Number.isFinite(itch?.downloads) ? itch.downloads : null;
    const plays = Number.isFinite(itch?.browserPlays) ? itch.browserPlays : null;
    const demoClicks = Number(demo?.total) || 0;

    if (downloads !== null) {
      card.hidden = false;
      setText("itch-total", number.format(downloads));
      setText("itch-note", itch.updated ? `Reported ${dateLong.format(new Date(`${itch.updated}T00:00:00Z`))}` : "Reported by the developer");
      return;
    }

    if (plays !== null) {
      card.hidden = false;
      setText("itch-total", number.format(plays));
      const label = card.querySelector(".stat-label");
      if (label) label.textContent = "itch.io browser plays";
      setText("itch-note", "Reported by the developer");
      return;
    }

    if (demoClicks > 0) {
      card.hidden = false;
      setText("itch-total", number.format(demoClicks));
      const label = card.querySelector(".stat-label");
      if (label) label.textContent = "Demo link clicks";
      setText("itch-note", "Clicks on the itch.io demo links from this site, last 30 days");
      return;
    }

    card.hidden = true;
  }

  function render(data) {
    const generated = parseDate(data.generated);
    const github = data.github || {};
    const site = data.site || {};

    setText("stamp", generated
      ? `Snapshot generated ${dateLong.format(generated)}. Source: GitHub Releases API and GoatCounter.`
      : "Snapshot generated daily.");

    setText("github-total", number.format(Number(github.total) || 0));
    setText("site-views", number.format(Number(site.pageviews) || 0));
    setText("site-clicks", number.format(Number(site.downloads?.total) || 0));

    if (site.days) {
      setText("site-views-note", `Last ${site.days} days`);
      setText("site-clicks-note", `Buttons pressed on the site, last ${site.days} days`);
    }

    renderChart(site.daily, site.end, site.days);
    renderPlatforms(github.byPlatform);
    renderReleases(github.releases);
    renderItch(data.itch, site.demo);
  }

  function showError() {
    setText("stamp", "The statistics snapshot could not be loaded. Please try again later.");
    for (const id of ["chart", "platforms"]) {
      const target = $(id);
      if (target) target.innerHTML = '<p class="chart-empty">Statistics are temporarily unavailable.</p>';
    }
    const releases = $("releases");
    if (releases) releases.innerHTML = '<tr><td colspan="4" class="chart-empty">Statistics are temporarily unavailable.</td></tr>';
  }

  fetch(`/stats/stats.json?ts=${Date.now()}`, { cache: "no-store" })
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    })
    .then(render)
    .catch((error) => {
      console.error("stats:", error);
      showError();
    });

  const year = $("year");
  if (year) year.textContent = new Date().getFullYear();
})();
