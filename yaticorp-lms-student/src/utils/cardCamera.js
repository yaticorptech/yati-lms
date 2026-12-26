/**
 * The camera for scanning a card's QR code (2026-11-21, the user: "I want a camera for the scanner" — on a laptop the
 * scanner only said "The camera is not available", whatever had stopped it).
 *
 * startCardCamera: the back camera where there is one (a phone); where there is none (a laptop), any camera the device
 * has. cameraTrouble: what stopped it, in words a student can act on — the site not allowed the camera, no camera, the
 * camera in another app, or an address the browser gives no camera to.
 */

import { explainPermission } from './permissionReason';

const SCAN = (box) => ({ fps: 10, qrbox: { width: box, height: box } });

/** Starts `inst` (an Html5Qrcode) on the best camera there is; rejects with the browser's reason when there is none. */
export const startCardCamera = async (inst, Html5Qrcode, box, onRead) => {
    if (typeof window !== 'undefined' && (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia)) {
        throw new Error('InsecureContext');
    }
    await explainPermission('camera');
    try {
        return await inst.start({ facingMode: 'environment' }, SCAN(box), onRead, () => {});
    } catch (first) {
        // Not allowed: asking another camera would only be refused again.
        if (/NotAllowed|Permission|denied/i.test(String(first?.name || '') + String(first?.message || first))) throw first;
        const cameras = await Html5Qrcode.getCameras().catch(() => []);
        if (!cameras.length) throw first;
        return inst.start(cameras[0].id, SCAN(box), onRead, () => {});
    }
};

/** Why the camera did not start, and what to do. `typeInstead` ends it (the card number, typed). */
export const cameraTrouble = (err, typeInstead = 'Type your card number instead.') => {
    const why = `${err?.name || ''} ${err?.message || err || ''}`;
    if (/InsecureContext/.test(why)) return `The camera only works when the site is opened at https:// or localhost. ${typeInstead}`;
    if (/NotAllowed|Permission|denied/i.test(why)) {
        return 'The camera is blocked for this site. Click the camera or lock icon at the left of the address bar, set Camera to Allow, then press the scan button again. On a Mac, also turn on your browser in System Settings → Privacy & Security → Camera.';
    }
    if (/NotFound|DevicesNotFound|not found|Overconstrained/i.test(why)) return `No camera was found on this device. ${typeInstead}`;
    if (/NotReadable|TrackStart|Could not start|in use/i.test(why)) return 'The camera is being used by another app (Zoom, Meet, Teams…). Close it, then press the scan button again.';
    return `The camera could not be started. ${typeInstead}`;
};
