'use client';

// The page's static markup (see lib/shell.js). React never manages what is inside: the page script does.
// If React ever has to redraw the page from scratch (a hydration mismatch, e.g. caused by a browser extension),
// it would otherwise replace this markup with the empty placeholder it was built with — so on the client, the
// markup already in the document is carried over into the redraw.
export default function Markup({ name, html }) {
  const live = typeof document !== 'undefined' ? document.querySelector(`[data-markup="${name}"]`)?.innerHTML : '';
  return (
    <div style={{ display: 'contents' }} data-markup={name} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: live || html }} />
  );
}
