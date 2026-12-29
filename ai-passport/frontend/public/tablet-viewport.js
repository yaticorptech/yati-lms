// Tablets (a short side of 600–899px, e.g. iPad mini / iPad in portrait) show the home page exactly like the
// desktop: the page is laid out 1024px wide and the browser scales it to fit the screen. Phones keep the phone
// layout, and computers are never affected (their screens are wider). Loaded in <head>, before anything is drawn.
(function () {
  try {
    var short = Math.min(screen.width, screen.height);
    if (short >= 600 && short < 900) {
      // the viewport tag may come after this script in <head>, so set it now and again once the page is parsed
      var set = function () {
        var all = document.querySelectorAll('meta[name="viewport"]');
        for (var i = 0; i < all.length; i++) all[i].setAttribute('content', 'width=1024, viewport-fit=cover');
      };
      set();
      document.addEventListener('DOMContentLoaded', set);
    }
  } catch (e) {}
})();
