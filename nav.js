/* TailRef Studio — small screen navigation */
(() => {
  "use strict";

  const button = document.querySelector(".nav-btn");
  const nav = document.querySelector(".site-nav");
  if (!button || !nav) return;

  const setOpen = (open) => {
    nav.classList.toggle("is-open", open);
    button.setAttribute("aria-expanded", String(open));
    document.body.classList.toggle("nav-open", open);
  };

  button.addEventListener("click", () => {
    setOpen(button.getAttribute("aria-expanded") !== "true");
  });

  nav.addEventListener("click", (event) => {
    if (event.target.closest("a")) setOpen(false);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && button.getAttribute("aria-expanded") === "true") {
      setOpen(false);
      button.focus();
    }
  });

  document.addEventListener("click", (event) => {
    if (button.getAttribute("aria-expanded") !== "true") return;
    if (event.target.closest(".site-head")) return;
    setOpen(false);
  });

  // Language menu: a plain <details> works without JS; close it politely.
  const langSwitch = document.querySelector(".lang-switch");
  if (langSwitch) {
    document.addEventListener("click", (event) => {
      if (langSwitch.open && !langSwitch.contains(event.target)) langSwitch.open = false;
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && langSwitch.open) {
        langSwitch.open = false;
        const summary = langSwitch.querySelector("summary");
        if (summary) summary.focus();
      }
    });
    langSwitch.addEventListener("click", (event) => {
      if (event.target.closest("a")) langSwitch.open = false;
    });
  }

  const desktop = window.matchMedia("(min-width: 901px)");
  desktop.addEventListener("change", (event) => {
    if (event.matches) setOpen(false);
  });

  // Support band: "Remind me later" hides it for 30 days.
  const band = document.querySelector("[data-support-strip]");
  if (band) {
    const close = band.querySelector("[data-support-close]");
    if (close) {
      close.addEventListener("click", () => {
        document.documentElement.classList.add("support-off");
        try {
          localStorage.setItem(
            "tailref-support-band",
            String(Date.now() + 30 * 24 * 60 * 60 * 1000)
          );
        } catch {
          /* storage can be unavailable; the band still closes for this page */
        }
      });
    }
  }
})();
