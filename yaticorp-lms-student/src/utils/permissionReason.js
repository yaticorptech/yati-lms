/**
 * Why the app needs the microphone or the camera, said once before the phone asks (2026-12-23, store review: "every
 * permission must say why it's needed, in plain words; ask only at the moment the feature is used").
 *
 * Only in the phone app (Android shows no reason of its own in its permission box). Once per kind per device: after
 * it has been read, the phone's own box comes straight away. One button, Continue, that always leads on to the
 * phone's box (Apple 5.1.1(iv): a screen before the system prompt must not stand in for it or look like it).
 * Plain DOM, like popupAlert.js, so helpers outside components can call it. Resolves when the student taps Continue.
 */
import { Capacitor } from '@capacitor/core';

const REASONS = {
    mic: {
        icon: '🎙️',
        title: 'Yati needs your microphone',
        text: 'So you can answer out loud in mock interviews, IELTS Speaking practice and Multilingo speaking practice. It listens only while you are answering, and only when you tap to start.'
    },
    camera: {
        icon: '📷',
        title: 'Yati needs your camera',
        text: 'To scan the QR code on your card. The camera is on only while the scanner is open.'
    }
};

const key = (kind) => `yati:perm-reason:${kind}`;
let open = null;

export const explainPermission = (kind) => {
    const r = REASONS[kind];
    if (!r || !Capacitor.isNativePlatform()) return Promise.resolve();
    try { if (localStorage.getItem(key(kind))) return Promise.resolve(); } catch { return Promise.resolve(); }
    if (open) return open;

    open = new Promise((resolve) => {
        const wrap = document.createElement('div');
        wrap.setAttribute('data-loop-avoid', '');
        wrap.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(15,23,42,.5);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);font-family:inherit';
        const box = document.createElement('div');
        box.setAttribute('role', 'dialog');
        box.setAttribute('aria-modal', 'true');
        box.style.cssText = 'width:100%;max-width:24rem;overflow:hidden;border-radius:24px;background:#fff;box-shadow:0 25px 50px -12px rgba(0,0,0,.35)';
        const head = document.createElement('div');
        head.style.cssText = 'padding:22px 24px 18px;color:#fff;background:linear-gradient(135deg,#4338ca,#4f46e5 50%,#7c3aed)';
        const icon = document.createElement('div');
        icon.textContent = r.icon;
        icon.setAttribute('aria-hidden', 'true');
        icon.style.cssText = 'width:44px;height:44px;border-radius:14px;display:flex;align-items:center;justify-content:center;font-size:22px;background:rgba(255,255,255,.18);box-shadow:inset 0 0 0 1px rgba(255,255,255,.3)';
        const h = document.createElement('h2');
        h.id = `perm-t-${Date.now()}`;
        h.textContent = r.title;
        h.style.cssText = 'margin:14px 0 0;font-size:20px;line-height:1.2;font-weight:900';
        head.append(icon, h);
        const body = document.createElement('div');
        body.style.cssText = 'padding:18px 24px 22px';
        const p = document.createElement('p');
        p.textContent = r.text;
        p.style.cssText = 'margin:0;font-size:14px;line-height:1.6;color:#475569';
        const next = document.createElement('p');
        next.textContent = 'Your phone will ask you next. You can change this any time in your phone\'s Settings.';
        next.style.cssText = 'margin:10px 0 0;font-size:12px;line-height:1.5;color:#94a3b8';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = 'Continue';
        btn.style.cssText = 'margin-top:18px;width:100%;border:0;cursor:pointer;border-radius:16px;padding:12px 20px;font:inherit;font-size:14px;font-weight:900;color:#fff;background:linear-gradient(90deg,#4f46e5,#4338ca 50%,#7c3aed)';
        body.append(p, next, btn);
        box.append(head, body);
        box.setAttribute('aria-labelledby', h.id);
        wrap.append(box);
        btn.addEventListener('click', () => {
            try { localStorage.setItem(key(kind), '1'); } catch { /* private mode: it shows again next time */ }
            wrap.remove();
            open = null;
            resolve();
        });
        document.body.append(wrap);
        btn.focus();
    });
    return open;
};
