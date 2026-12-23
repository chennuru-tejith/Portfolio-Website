// Runs before anything is drawn, so the page never flashes the wrong colours.
(function () { var t = "auto"; try { t = localStorage.getItem("campus-konnect-theme") || "auto"; } catch (e) {} document.documentElement.dataset.theme = t === "auto" ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : t; })();
