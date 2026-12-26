/**
 * A passport ID the student arrived with: the sticker's QR opens
 * <app>/passport/<ID>, which keeps the ID here until it is used — at sign-up
 * (the AI Passport step) or by the claim popup once they are signed in.
 */
const KEY = 'yati.passportCode';
const DISMISS_KEY = 'yati.passportPopupDismissedAt';

export const cleanPassport = (raw) => String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 64);

export const setPendingPassport = (code) => { try { localStorage.setItem(KEY, cleanPassport(code)); } catch { /* storage off */ } };
export const getPendingPassport = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
export const clearPendingPassport = () => { try { localStorage.removeItem(KEY); } catch { /* storage off */ } };

/** "Later" hides the popup until the next sign-in (a new login token); a scanned QR link brings it back at once. */
const sessionMark = () => { try { return (localStorage.getItem('studentToken') || '').slice(-24); } catch { return ''; } };
export const dismissPassportPopup = () => { try { localStorage.setItem(DISMISS_KEY, sessionMark()); } catch { /* storage off */ } };
export const popupDismissedRecently = () => {
    try { const m = sessionMark(); return Boolean(m) && localStorage.getItem(DISMISS_KEY) === m; } catch { return false; }
};

// Whether the claim popup is on screen (2026-12-22): the Google Drive prompt waits until it closes, so a student who
// just signed in never gets two popups stacked. Closing it announces 'yati:passport-popup-closed'.
let popupOpen = false;
export const isPassportPopupOpen = () => popupOpen;
export const setPassportPopupOpen = (open) => {
    const was = popupOpen;
    popupOpen = Boolean(open);
    if (was && !popupOpen) window.dispatchEvent(new Event('yati:passport-popup-closed'));
};
