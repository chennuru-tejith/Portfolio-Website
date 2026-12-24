// Links to the old one-page site (such as ./#work) now live on pages.html.
(function () {
  var h = location.hash.slice(1);
  if (/[?&]view=resume/.test(location.search)) location.replace("pages.html?view=resume");
  else if (h && !/^(home|top|start|chapters|hero|years|school|paper|built|people|photos|end)$/.test(h)) location.replace("pages.html#" + h);
})();
