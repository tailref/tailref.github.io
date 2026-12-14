/* TailRef Studio — site behaviour
   Keeps download buttons pointing at the newest release, and highlights the
   build that matches the visitor's operating system. */

(() => {
  "use strict";

  const REPO = "Roxsmb/tailref";
  const FALLBACK_VERSION = "1.4.6";

  // Translated pages define window.TAILREF_I18N before loading this file.
  const I18N = window.TAILREF_I18N || {};

  const PRIMARY = {
    windows: { label: I18N.downloadWindows || "Download for Windows", asset: "Windows-TailRef-{v}-Setup.exe", size: "163 MB" },
    macos: { label: I18N.downloadMacos || "Download for macOS", asset: "macOS-TailRef-{v}-arm64.dmg", size: "149 MB" },
    linux: { label: I18N.downloadLinux || "Download for Linux", asset: "Linux-TailRef-{v}-x86_64.AppImage", size: "183 MB" },
  };

  const OS_NAME = { windows: I18N.windows || "Windows", macos: I18N.macos || "macOS", linux: I18N.linux || "Linux" };

  function detectOS() {
    const ua = navigator.userAgent || "";
    const platform = navigator.userAgentData && navigator.userAgentData.platform;
    const p = (platform || navigator.platform || "").toLowerCase();

    if (/iphone|ipad|ipod|android/i.test(ua)) return null;
    if (p.includes("mac") || /macintosh/i.test(ua)) return "macos";
    if (p.includes("win") || /windows/i.test(ua)) return "windows";
    if (p.includes("linux") || /linux|x11/i.test(ua)) return "linux";
    return null;
  }

  function formatSize(bytes) {
    if (!bytes || typeof bytes !== "number") return null;
    const mb = bytes / (1024 * 1024);
    return `${Math.round(mb)} MB`;
  }

  function assetURL(version, asset) {
    return `https://github.com/${REPO}/releases/download/v${version}/${asset.replace("{v}", version)}`;
  }

  function applyOS(os) {
    if (!os) return;
    const config = PRIMARY[os];
    if (!config) return;

    document.querySelectorAll("[data-os-label]").forEach((el) => {
      el.textContent = config.label;
      el.dataset.os = os;
    });

    const card = document.querySelector(`.os-card[data-os="${os}"]`);
    if (card) card.classList.add("is-current");

    const hint = document.querySelector("[data-os-hint]");
    if (hint) {
      hint.textContent = (I18N.osHint || "Your system: {os}").replace("{os}", OS_NAME[os]);
      hint.hidden = false;
    }
  }

  function setPrimaryHref(version) {
    const os = detectOS();
    if (!os) return;
    const config = PRIMARY[os];
    const url = assetURL(version, config.asset);
    document.querySelectorAll("[data-os-label]").forEach((el) => {
      el.setAttribute("href", url);
    });
  }

  function setSizes(assetsByName, version) {
    const os = detectOS();
    if (!os) return;
    const asset = assetsByName.get(PRIMARY[os].asset.replace("{v}", version));
    const size = asset ? formatSize(asset.size) : null;
    if (!size) return;
    document.querySelectorAll("[data-os-size]").forEach((el) => {
      el.textContent = size;
    });
  }

  async function refreshFromLatestRelease() {
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { Accept: "application/vnd.github+json" },
      cache: "no-store",
    });
    if (!res.ok) return;

    const release = await res.json();
    const version = String(release.tag_name || "").replace(/^v/, "");
    if (!version) return;

    const assetsByName = new Map();
    (release.assets || []).forEach((asset) => assetsByName.set(asset.name, asset));

    document.querySelectorAll("[data-asset]").forEach((link) => {
      const name = link.dataset.asset.replace("{v}", version);
      const asset = assetsByName.get(name);
      if (asset) link.setAttribute("href", asset.browser_download_url);
    });

    document.querySelectorAll("[data-version]").forEach((el) => {
      el.textContent = version;
    });

    setPrimaryHref(version);
    setSizes(assetsByName, version);
  }

  function initHeroVideo() {
    const video = document.querySelector("[data-hero-video]");
    if (!video) return;

    const shell = video.closest(".hero-video");
    const toggle = document.querySelector("[data-video-toggle]");
    const label = toggle ? toggle.querySelector("[data-video-label]") : null;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const connection =
      navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    const saveData = Boolean(connection && connection.saveData);
    let userPaused = false;
    let inView = false;

    const sync = (playing) => {
      if (shell) shell.classList.toggle("is-paused", !playing);
      if (!toggle) return;
      toggle.setAttribute("aria-label", playing ? "Pause the video" : "Play the video");
      if (label) label.textContent = playing ? "Pause" : "Play";
    };

    const play = () => {
      const attempt = video.play();
      if (attempt && typeof attempt.catch === "function") attempt.catch(() => sync(false));
    };

    const canAutoPlay = () => !motion.matches && !saveData;

    if (toggle) {
      toggle.addEventListener("click", () => {
        if (video.paused) {
          userPaused = false;
          play();
        } else {
          userPaused = true;
          video.pause();
        }
      });
    }

    video.addEventListener("play", () => sync(true));
    video.addEventListener("pause", () => sync(false));

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        if (!video.paused) video.pause();
      } else if (inView && !userPaused && canAutoPlay()) {
        play();
      }
    });

    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            inView = entry.isIntersecting;
            if (entry.isIntersecting) {
              if (!userPaused && canAutoPlay()) play();
            } else if (!video.paused) {
              video.pause();
            }
          }
        },
        { threshold: 0.3 }
      );
      observer.observe(video);
    } else if (canAutoPlay()) {
      play();
    }
  }

  function initLookStage() {
    const root = document.querySelector("[data-look]");
    if (!root) return;

    const tabs = Array.from(root.querySelectorAll("[data-look-tab]"));
    const panels = Array.from(root.querySelectorAll("[data-look-panel]"));
    if (!tabs.length || tabs.length !== panels.length) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const connection =
      navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    const saveData = Boolean(connection && connection.saveData);
    const canAutoPlay = () => !motion.matches && !saveData;

    const videoOf = (panel) => panel.querySelector("[data-look-video]");
    const toggleOf = (panel) => panel.querySelector("[data-look-toggle]");
    let active = 0;
    let inView = false;
    let userPaused = false;

    const syncVideo = (video) => {
      if (!video) return;
      const panel = video.closest("[data-look-panel]");
      const shell = panel ? panel.querySelector(".look-media") : null;
      const toggle = toggleOf(panel);
      const name = video.dataset.lookName || "gallery";
      const playing = !video.paused;
      if (shell) shell.classList.toggle("is-paused", !playing);
      if (toggle) toggle.setAttribute("aria-label", `${playing ? "Pause" : "Play"} the ${name} loop`);
    };

    const playVideo = (video) => {
      if (!video) return;
      const attempt = video.play();
      if (attempt && typeof attempt.catch === "function") attempt.catch(() => syncVideo(video));
    };

    const activeVideo = () => videoOf(panels[active]);

    const playActive = () => {
      const video = activeVideo();
      if (video && inView && !userPaused && canAutoPlay()) playVideo(video);
    };

    const select = (index, focus = false) => {
      if (index < 0) index = tabs.length - 1;
      if (index >= tabs.length) index = 0;
      active = index;
      userPaused = false;

      tabs.forEach((tab, i) => {
        const selected = i === index;
        tab.setAttribute("aria-selected", String(selected));
        tab.tabIndex = selected ? 0 : -1;
      });

      panels.forEach((panel, i) => {
        panel.hidden = i !== index;
        if (i !== index) {
          const video = videoOf(panel);
          if (video && !video.paused) video.pause();
        }
      });

      syncVideo(activeVideo());
      playActive();
      if (focus) tabs[index].focus();
    };

    tabs.forEach((tab, index) => {
      tab.addEventListener("click", () => select(index));
      tab.addEventListener("keydown", (event) => {
        if (event.key === "ArrowRight" || event.key === "ArrowDown") {
          event.preventDefault();
          select(index + 1, true);
        } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
          event.preventDefault();
          select(index - 1, true);
        } else if (event.key === "Home") {
          event.preventDefault();
          select(0, true);
        } else if (event.key === "End") {
          event.preventDefault();
          select(tabs.length - 1, true);
        }
      });
    });

    panels.forEach((panel) => {
      const video = videoOf(panel);
      const toggle = toggleOf(panel);
      if (!video) return;
      video.addEventListener("play", () => syncVideo(video));
      video.addEventListener("pause", () => syncVideo(video));
      if (toggle) {
        toggle.addEventListener("click", () => {
          if (video.paused) {
            userPaused = false;
            playVideo(video);
          } else {
            userPaused = true;
            video.pause();
          }
        });
      }
      syncVideo(video);
    });

    if (motion.addEventListener) {
      motion.addEventListener("change", () => {
        if (!motion.matches) return;
        const video = activeVideo();
        if (video && !video.paused) {
          userPaused = true;
          video.pause();
        }
      });
    }

    document.addEventListener("visibilitychange", () => {
      const video = activeVideo();
      if (!video) return;
      if (document.hidden) {
        if (!video.paused) video.pause();
      } else if (inView && !userPaused && canAutoPlay()) {
        playVideo(video);
      }
    });

    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            inView = entry.isIntersecting;
            const video = activeVideo();
            if (!video) continue;
            if (entry.isIntersecting) {
              if (!userPaused && canAutoPlay()) playVideo(video);
            } else if (!video.paused) {
              video.pause();
            }
          }
        },
        { threshold: 0.35 }
      );
      observer.observe(root.querySelector(".look-stage"));
    } else {
      inView = true;
      playActive();
    }

    select(0);
  }

  function init() {
    const os = detectOS();
    applyOS(os);
    setPrimaryHref(FALLBACK_VERSION);
    initHeroVideo();
    initLookStage();

    const year = document.getElementById("year");
    if (year) year.textContent = String(new Date().getFullYear());

    refreshFromLatestRelease().catch(() => {
      /* offline or rate-limited: the static links already point at the current release */
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
