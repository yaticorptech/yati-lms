/**
 * The "claim your wallet bonus" popup, over the dashboard, for a signed-in
 * student whose card has no AI Passport linked yet. It comes:
 *  - at once, with the ID filled in, when the passport's QR link opened the app;
 *  - otherwise at every sign-in until the reward is claimed ("Later" hides it until the next sign-in).
 *    Claimed means the reward reached the wallet — a book linked to the card whose
 *    reward never arrived still shows it, with that book's ID filled in.
 * Not while the profile-picture gate is up, nor while an admin views as the student, nor for a
 * demo (presentation) card (2026-11-19: nothing pops up over a presentation).
 */
import React, { useContext, useEffect, useState, useSyncExternalStore } from 'react';
import { X } from 'lucide-react';
import { AuthContext } from '../../context/AuthContext';
import api from '../../utils/api';
import { ADMIN_VIEW_KEY } from '../../utils/sessionExpiry';
import PassportClaim from './PassportClaim';
import useLive from '../../live/useLive';
import { isDemoCard } from '../../utils/demoSwitch';
import { isAvatarPicture } from '../../utils/avatarPicture';
import { getPendingPassport, clearPendingPassport, dismissPassportPopup, popupDismissedRecently, setPassportPopupOpen } from './passportPending';
import { consentRequest, subscribe as subscribeGoogle } from '../../integrations/google/googleStore';

const adminIsViewing = () => { try { return !!localStorage.getItem(ADMIN_VIEW_KEY); } catch { return false; } };

export default function PassportClaimPopup() {
    const { user } = useContext(AuthContext);
    const [status, setStatus] = useState(null);
    const [code, setCode] = useState('');
    const [show, setShow] = useState(false);
    // After the photo gate (same rule as ProfilePictureGate: an org student's avatar is not a photo).
    const hasPhoto = Boolean(user?.profilePicture) && !(user?.organizationId && isAvatarPicture(user.profilePicture));
    const ready = Boolean(user && hasPhoto && !adminIsViewing() && !isDemoCard(user));

    useEffect(() => {
        if (!ready) return undefined;
        let alive = true;
        const check = () => {
            const pending = getPendingPassport();
            if (!pending && popupDismissedRecently()) return;
            api.get('/user/passport').then((r) => {
                if (!alive) return;
                if (r.data.claimed) { clearPendingPassport(); return; }
                setStatus(r.data); setCode(pending || r.data.code || ''); setShow(true);
            }).catch(() => {});
        };
        // A moment after the dashboard settles, not over its first paint.
        const t = setTimeout(check, 1200);
        // The QR link opened while signed in: bring it up now.
        window.addEventListener('yati:passport-pending', check);
        return () => { alive = false; clearTimeout(t); window.removeEventListener('yati:passport-pending', check); };
    }, [ready, user?._id]);

    // Live: an admin approving (or declining) a request changes the wallet stream. Approved →
    // the popup steps aside and the app's "added to your wallet" celebration shows; declined →
    // the popup shows the note. No refresh.
    useLive('wallet', () => {
        if (!show) return;
        api.get('/user/passport').then((r) => {
            if (r.data.claimed) { clearPendingPassport(); setShow(false); setStatus(null); return; }
            setStatus(r.data);
        }).catch(() => {});
    }, { enabled: ready && show });

    const later = () => { dismissPassportPopup(); setShow(false); };
    useEffect(() => {
        if (!show) return undefined;
        const onKey = (e) => { if (e.key === 'Escape') later(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    });

    // Never stacked on the Google Drive prompt (2026-12-22): while that is up this one waits, and shows once it closes.
    const driveAsking = Boolean(useSyncExternalStore(subscribeGoogle, consentRequest, consentRequest));
    const visible = show && Boolean(status) && !driveAsking;
    useEffect(() => { setPassportPopupOpen(visible); }, [visible]);
    useEffect(() => () => setPassportPopupOpen(false), []);
    if (!visible) return null;

    return (
        <div className="fixed inset-0 z-[90] flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) later(); }}>
            <div role="dialog" aria-modal="true" aria-labelledby="passport-popup-title"
                className="relative max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:max-w-md sm:rounded-3xl">
                <button type="button" onClick={later} aria-label="Close"
                    className="absolute top-3 right-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/25 hover:bg-white/25">
                    <X size={17} />
                </button>
                <PassportClaim variant="modal" status={status} initialCode={code} onClose={() => setShow(false)} />
            </div>
        </div>
    );
}
