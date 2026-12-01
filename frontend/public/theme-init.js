// Applies the saved (or OS) color theme before Angular boots, so the page never flashes.
// Loaded as an external file so the Content-Security-Policy needs no inline scripts.
(function () {
  var saved = null;
  try {
    saved = localStorage.getItem('theme');
  } catch (e) {}
  var dark = saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.setAttribute('data-bs-theme', dark ? 'dark' : 'light');
})();
