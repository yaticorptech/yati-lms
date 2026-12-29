// The home page always opens at the top, a refresh too. Loaded in <head>, before anything is drawn:
//  · the browser is told now not to put back the old scroll position (it used to, for a moment, before main.js
//    could undo it: the visitor saw the X3 Card section, standing still, and then the page jumped to the top);
//  · a visitor who starts scrolling before the page has finished loading is noted (window.__userScrolled), so
//    main.js does not pull them back to the top when it starts.
(function () {
  try {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    window.__userScrolled = false;
    var mark = function () {
      window.__userScrolled = true;
    };
    var opts = { capture: true, passive: true, once: true };
    window.addEventListener('wheel', mark, opts);
    window.addEventListener('touchmove', mark, opts);
    window.addEventListener('keydown', function (e) {
      if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'End', 'Home', ' ', 'Spacebar'].indexOf(e.key) >= 0) mark();
    }, { capture: true, passive: true });
  } catch (e) {}
})();
