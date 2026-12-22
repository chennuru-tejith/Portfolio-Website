// Written by build.js from content/site.json. Don't edit this file.
(function (D, E) { Object.keys(E).forEach(function (k) { D[k] = k === "profile" ? Object.assign({}, D.profile, E.profile) : E[k]; }); })(window.PORTFOLIO, {});
