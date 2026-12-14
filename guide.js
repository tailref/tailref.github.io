/* TailRef Studio — field guide behaviour
   Reading progress, contents highlighting, figure lightbox. */
(() => {
  "use strict";

  const doc = document.documentElement;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* ---------- reading progress ---------- */

  const bar = document.querySelector(".guide-progress i");
  const railFill = document.querySelector(".rail-progress i");
  const railPct = document.querySelector(".rail-pct");

  const updateProgress = () => {
    const max = doc.scrollHeight - window.innerHeight;
    const ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    const pct = Math.round(ratio * 100);
    if (bar) bar.style.width = pct + "%";
    if (railFill) railFill.style.setProperty("--rail-fill", pct + "%");
    if (railPct) railPct.textContent = pct + "%";
  };

  let ticking = false;
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      updateProgress();
      syncContents();
      ticking = false;
    });
  };

  /* ---------- contents highlighting ---------- */

  const railLinks = Array.from(document.querySelectorAll(".rail-toc a[href^='#']"));
  const watched = railLinks
    .map((link) => document.querySelector(link.getAttribute("href")))
    .filter(Boolean);

  function syncContents() {
    if (!watched.length) return;
    const line = window.innerHeight * 0.28;
    let active = watched[0];
    for (const section of watched) {
      if (section.getBoundingClientRect().top <= line) active = section;
      else break;
    }
    for (const link of railLinks) {
      link.classList.toggle(
        "is-current",
        link.getAttribute("href") === "#" + active.id
      );
    }
  }

  /* ---------- mobile contents ---------- */

  const mobileToc = document.querySelector(".guide-toc-mobile");
  if (mobileToc) {
    mobileToc.addEventListener("click", (event) => {
      if (event.target.closest("a")) mobileToc.open = false;
    });
  }

  /* ---------- lightbox ---------- */

  const zoom = document.getElementById("zoom");
  const zoomImg = zoom ? zoom.querySelector("img") : null;
  const zoomCap = zoom ? zoom.querySelector(".zoom-cap") : null;
  const zoomClose = zoom ? zoom.querySelector(".zoom-close") : null;
  let lastFocus = null;

  function captionFor(button) {
    const fig = button.closest("figure");
    if (!fig) return { text: "", hint: "" };
    const caption = fig.querySelector("figcaption");
    if (!caption) return { text: "", hint: "" };
    const clone = caption.cloneNode(true);
    clone.querySelectorAll(".fig-hint, .fig-no").forEach((node) => node.remove());
    return { text: clone.textContent.replace(/\s+/g, " ").trim(), hint: "" };
  }

  function openZoom(button) {
    if (!zoom || !zoomImg) return;
    const img = button.querySelector("img");
    if (!img) return;
    lastFocus = button;
    zoomImg.src = img.currentSrc || img.src;
    zoomImg.alt = img.alt || "";
    if (zoomCap) zoomCap.textContent = captionFor(button).text;
    zoom.hidden = false;
    document.body.style.overflow = "hidden";
    requestAnimationFrame(() => zoom.classList.add("is-open"));
    if (zoomClose) zoomClose.focus({ preventScroll: true });
  }

  function closeZoom() {
    if (!zoom || zoom.hidden) return;
    zoom.classList.remove("is-open");
    const finish = () => {
      zoom.hidden = true;
      zoomImg.removeAttribute("src");
      document.body.style.overflow = "";
      if (lastFocus) lastFocus.focus({ preventScroll: true });
    };
    if (reduceMotion.matches) finish();
    else window.setTimeout(finish, 170);
  }

  document.querySelectorAll(".plate-open").forEach((button) => {
    button.addEventListener("click", () => openZoom(button));
  });

  if (zoom) {
    if (zoomClose) zoomClose.addEventListener("click", closeZoom);
    zoom.addEventListener("click", (event) => {
      if (event.target === zoom) closeZoom();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !zoom.hidden) {
        event.preventDefault();
        closeZoom();
      }
      if (event.key === "Tab" && !zoom.hidden) {
        /* The lightbox holds one control; keep focus on it. */
        event.preventDefault();
        if (zoomClose) zoomClose.focus();
      }
    });
  }

  /* ---------- boot ---------- */

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll, { passive: true });
  updateProgress();
  syncContents();
})();
