(() => {
  "use strict";

  const storageKey = "kea-site-theme";
  const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
  const root = document.documentElement;
  let preference = "system";

  function setTheme() {
    root.dataset.theme = preference === "system"
      ? (systemTheme.matches ? "dark" : "light")
      : preference;
  }

  try {
    const savedPreference = window.localStorage.getItem(storageKey);
    if (savedPreference === "light" || savedPreference === "dark" || savedPreference === "system") {
      preference = savedPreference;
    }
  } catch (error) {
    if (!(error instanceof DOMException) || error.name !== "SecurityError") {
      throw error;
    }
    console.warn("Theme preference storage is unavailable; using the system theme for this visit.");
  }

  setTheme();
  if (typeof systemTheme.addEventListener === "function") {
    systemTheme.addEventListener("change", () => {
      if (preference === "system") {
        setTheme();
      }
    });
  } else if (typeof systemTheme.addListener === "function") {
    systemTheme.addListener(() => {
      if (preference === "system") {
        setTheme();
      }
    });
  }

  function addThemeControl() {
    const footerLinks = document.querySelector(".site-footer .footer-links");
    if (!footerLinks) {
      return;
    }

    const label = document.createElement("label");
    label.className = "theme-control";
    const caption = document.createElement("span");
    caption.textContent = "Theme";
    const select = document.createElement("select");
    select.className = "theme-select";
    select.setAttribute("aria-label", "Color theme");

    [
      ["system", "System"],
      ["light", "Light"],
      ["dark", "Dark"],
    ].forEach(([value, text]) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = text;
      select.append(option);
    });

    select.value = preference;
    select.addEventListener("change", () => {
      preference = select.value;
      setTheme();
      try {
        window.localStorage.setItem(storageKey, preference);
      } catch (error) {
        if (!(error instanceof DOMException) || error.name !== "SecurityError") {
          throw error;
        }
        console.warn("Theme preference could not be saved; it will apply for this visit only.");
      }
    });

    label.append(caption, select);
    footerLinks.append(label);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", addThemeControl, { once: true });
  } else {
    addThemeControl();
  }
})();
