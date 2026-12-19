import { useEffect } from 'react';

/**
 * The phone's own keyboard for the games that are typed (2026-12-19, the user: "their keyboard must be opened").
 *
 * A phone only raises its keyboard when a field is focused during a tap. A game's field usually appears a moment
 * after the tap on "Start level", too late for that. So:
 *   primeKeyboard(mode)      — call it in the Start tap: it focuses a tiny hidden field, which raises the keyboard;
 *                              the game's real field then takes the focus over and the keyboard stays up.
 *   useMobileKeyboard(ref, active) — while the game is being typed, focuses the field, and any tap on the board
 *                              (not on a button) brings the keyboard back if the player closed it.
 * On a computer both do nothing beyond the ordinary focus.
 */
export const isTouch = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;
/** A phone or tablet: a narrow screen or a finger for a pointer. */
export const onPhone = () => typeof window !== 'undefined' && (window.innerWidth < 640 || isTouch());

let primer = null;

export function primeKeyboard(mode = 'text') {
  if (!isTouch()) return;
  if (!primer) {
    primer = document.createElement('input');
    primer.setAttribute('aria-hidden', 'true');
    primer.tabIndex = -1;
    primer.autocomplete = 'off';
    // 16px keeps iOS from zooming the page in on focus.
    primer.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:1px;opacity:0;border:0;padding:0;font-size:16px;pointer-events:none';
    document.body.appendChild(primer);
  }
  primer.inputMode = mode;
  primer.value = '';
  primer.focus({ preventScroll: true });
}

export function releaseKeyboard() {
  if (primer && document.activeElement === primer) primer.blur();
}

export function useMobileKeyboard(ref, active) {
  useEffect(() => {
    if (!active) return undefined;
    ref.current?.focus();
    if (!isTouch()) return undefined;
    const onTap = (e) => {
      if (e.target?.closest?.('button, a, input, textarea, select, [role="button"]')) return;
      ref.current?.focus();
    };
    document.addEventListener('touchend', onTap);
    return () => { document.removeEventListener('touchend', onTap); releaseKeyboard(); };
  }, [ref, active]);
}
