// Back buttons (the arrow beside the Home icon): go to the page the visitor was on before. When there is none —
// the page was opened in a new tab or from a bookmark — the link's own address (the home page) is followed.
document.addEventListener('click', (e) => {
  const back = e.target.closest?.('a[data-back]');
  if (!back || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
  if (history.length < 2) return;
  e.preventDefault();
  history.back();
});
