// Home page: the gallery globe above the pricing card. Its photos and its code (gallery.js) are fetched only when the
// visitor scrolls near it, so the top of the page loads as fast as before.
const globe = document.querySelector('#glGlobe');
if (globe) {
  const start = () => {
    globe.querySelectorAll('img[loading="lazy"]').forEach((img) => (img.loading = 'eager'));
    import('./gallery.js');
  };
  if (!('IntersectionObserver' in window)) start();
  else {
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (io.disconnect(), start()), { rootMargin: '900px 0px' });
    io.observe(globe);
  }
}
