/* TailRef Studio — privacy-friendly analytics
   GoatCounter is cookieless: no cookies, no fingerprinting, no personal data.
   The site code below is public by design; the API token lives only in GitHub
   Actions secrets and is never shipped to the browser. */

(() => {
  "use strict";

  const SITE_CODE = "tailref";
  const ENDPOINT = `https://${SITE_CODE}.goatcounter.com/count`;
  const IS_PUBLIC_SITE = location.protocol === "https:" && /(^|\.)tailref\.github\.io$/.test(location.hostname);

  // Load GoatCounter only on the real site, so local previews never pollute stats.
  if (IS_PUBLIC_SITE) {
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://gc.zgo.at/count.js";
    script.setAttribute("data-goatcounter", ENDPOINT);
    document.head.appendChild(script);
  }

  function track(path, title) {
    if (!IS_PUBLIC_SITE || !path) return;
    if (window.goatcounter && typeof window.goatcounter.count === "function") {
      window.goatcounter.count({ path, title: title || undefined, event: true });
      return;
    }
    // Fallback for a click that happens before count.js has loaded.
    const query = new URLSearchParams({ p: path, e: "1" });
    if (title) query.set("t", title);
    try {
      fetch(`${ENDPOINT}?${query.toString()}`, { keepalive: true, mode: "no-cors" });
    } catch (_) {
      /* analytics must never break navigation */
    }
  }

  function labelOf(link) {
    return (link.getAttribute("aria-label") || link.textContent || "").replace(/\s+/g, " ").trim().slice(0, 120);
  }

  document.addEventListener(
    "click",
    (event) => {
      const link = event.target.closest("a[data-track], a[data-lang]");
      if (!link) return;

      // Remember an explicit language choice so the root page does not
      // auto-redirect the visitor on their next visit.
      const lang = link.getAttribute("data-lang");
      if (lang) {
        try {
          localStorage.setItem("tailref-lang", lang);
        } catch (_) {
          /* private mode: the redirect simply stays available */
        }
      }

      let path = link.getAttribute("data-track");
      if (!path) return;

      // The hero button changes with the visitor's OS; include it in the path.
      if (link.hasAttribute("data-os-label") && link.dataset.os) {
        path += `-${link.dataset.os}`;
      }

      track(path, labelOf(link));
    },
    true
  );
})();
