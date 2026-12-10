/**
 * The phone's bottom bar (scrolling since 2026-10-29): Home stays put on the
 * left; Career Path, Multilingo and Games come first in a strip that scrolls,
 * a › says there is more, then Job Preparation, Courses, the activities, and
 * Me (the profile) last. My Profile is never a tab of its own.
 *
 * Measured at true phone widths. Headless Chrome will not open a window under
 * 500px, so these run through the harness's device mode.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { screen, srcFile, skipWithoutStyles, DEVICES } from './harness.js';

const entry = `
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import MobileBottomNav from '${srcFile('components/MobileBottomNav.jsx')}';
createRoot(document.getElementById('root')).render(
  <MemoryRouter initialEntries={['/career']}><MobileBottomNav isJobsEnabled isCareerPathEnabled /></MemoryRouter>
);`;

const measure = `
    // Let the active item's pop animation settle.
    await new Promise((r) => setTimeout(r, 600));
    const links = [...document.querySelectorAll('nav a')];
    const labels = links.map((a) => a.querySelector('span.whitespace-nowrap'));
    const boxes = labels.map((l) => l.getBoundingClientRect());
    const bar = document.querySelector('nav > div').getBoundingClientRect();
    return {
        vw: innerWidth,
        items: links.map((a, i) => ({ href: a.getAttribute('href'), label: labels[i].textContent, name: a.getAttribute('aria-label'), current: a.getAttribute('aria-current') })),
        gaps: boxes.slice(1).map((b, i) => b.left - boxes[i].right),
        firstLeft: boxes[0].left, lastRight: boxes.at(-1).right, barLeft: bar.left, barRight: bar.right,
        pageScrolls: document.documentElement.scrollWidth > innerWidth,
        stripScrolls: (() => { const el = links[1].parentElement; return el.scrollWidth > el.clientWidth; })(),
        more: Boolean(document.querySelector('nav button[aria-label="More sections"]')),
        me: Boolean(document.querySelector('nav button[aria-haspopup="menu"]'))
    };`;

const PHONES = ['galaxyZFold6Folded', 'galaxyA55', 'pixel9', 'iPhone16ProMax'];

describe('phone bottom bar', { skip: skipWithoutStyles }, () => {
    for (const name of PHONES) {
        test(`${name} (${DEVICES[name].width}px): Home fixed, the rest scroll, labels apart`, async () => {
            const { result, errors } = await screen({ entry, api: 'export default {};', styles: true, device: DEVICES[name], script: measure });
            assert.deepEqual(errors, []);
            assert.equal(result.vw, DEVICES[name].width, 'the page is laid out at the phone\'s width');

            assert.deepEqual(result.items.map((i) => i.label),
                ['Home', 'Career Path', 'Multilingo', 'Games', 'Job Preparation', 'My Courses', 'Competitions', 'Tips']);
            assert.ok(!result.items.some((i) => i.href === '/profile'), 'My Profile is not a tab: it is under Me');
            assert.ok(result.me, 'Me is in the bar');
            assert.equal(result.items[1].href, '/career');
            assert.equal(result.items[1].current, 'page', 'Career Path is marked as the page you are on');
            // Voice control says what is on screen: every accessible name starts with the word under the icon.
            for (const item of result.items) assert.ok(item.name.startsWith(item.label), `"${item.name}" starts with "${item.label}"`);
            assert.deepEqual(result.items.map((i) => i.name),
                ['Home (Dashboard)', 'Career Path', 'Multilingo', 'Games', 'Job Preparation', 'My Courses', 'Competitions', 'Tips & Tricks']);

            // A gap at or below zero means two words touch or overlap.
            assert.ok(Math.min(...result.gaps) > 2, `closest labels are ${Math.min(...result.gaps).toFixed(1)}px apart`);
            assert.ok(result.firstLeft >= result.barLeft, 'Home sits inside the bar');
            assert.ok(result.stripScrolls && result.more, 'the rest scroll, with a › to say there is more');
            assert.equal(result.pageScrolls, false, 'the bar does not widen the page');
        });
    }
});
