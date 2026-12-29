'use client';
import { useEffect } from 'react';

// The scripts each page ran before the move to Next.js, in the same order. They work on the page's markup
// directly, so they start once it is on screen (in the browser only — never during the build).
// Home: the X3 Card story (evolve.js, the section right under the first one) goes first. It is small and needs
// none of the others, and behind main.js and the 3D globe (three.js) it started seconds late, so a visitor who
// reached it early saw the card standing still instead of breaking.
const SCRIPTS = {
  home: [() => import('../src/evolve.js'), () => import('../src/main.js'), () => import('../src/globe-home.js'), () => import('../src/share.js'), () => import('../src/video-talks.js'), () => import('../src/salesiq.js')],
  checkout: [() => import('../src/checkout.js'), () => import('../src/salesiq.js')],
  sheru: [() => import('../src/sheru.js')], // the Sheru Bhai Club card maker (markup/sheru-bhai.html)
  track: [() => import('../src/track.js'), () => import('../src/back.js'), () => import('../src/salesiq.js')],
  console: [() => import('../src/admin.js')],
  gallery: [() => import('../src/gallery.js'), () => import('../src/back.js'), () => import('../src/salesiq.js')],
  offer: [], // only sends the visitor on to /checkout (markup/offer.html)
  legal: [() => import('../src/motion.js'), () => import('../src/back.js'), () => import('../src/salesiq.js')],
};

export default function Boot({ page }) {
  useEffect(() => {
    (async () => {
      for (const run of SCRIPTS[page]) await run();
    })();
  }, [page]);
  return null;
}
