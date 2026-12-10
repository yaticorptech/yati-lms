import { Capacitor } from '@capacitor/core';
import { isExternalLink } from './links';

export const isNative = () => Capacitor.isNativePlatform();

/**
 * What the native shell needs from the admin web app, done once at start-up
 * and only inside the app: the splash goes after the first paint, the status
 * bar takes the header's colour, Android's back button walks the app's own
 * history and leaves from the first screen, and links to the outside web open
 * in the system browser sheet rather than navigating the web view away.
 */
export async function initNative() {
    if (!isNative()) return;
    document.documentElement.setAttribute('data-native', Capacitor.getPlatform());
    const [{ App }, { Browser }, { SplashScreen }, { StatusBar, Style }] = await Promise.all([
        import('@capacitor/app'), import('@capacitor/browser'), import('@capacitor/splash-screen'), import('@capacitor/status-bar')
    ]);
    requestAnimationFrame(() => setTimeout(() => SplashScreen.hide().catch(() => {}), 50));
    StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
    if (Capacitor.getPlatform() === 'android') StatusBar.setBackgroundColor({ color: '#312e81' }).catch(() => {});
    const goBack = (canGoBack) => {
        if (canGoBack && window.history.length > 1) window.history.back();
        else App.exitApp();
    };
    App.addListener('backButton', ({ canGoBack }) => {
        // An open popup gets the press first, so back closes it instead of leaving the page or the app.
        // Escape first: the panel's popups close on it (the topmost one only). Older popups, and the
        // phone's sidebar, close on a tap of their dark backdrop instead: if the popup is still there
        // a moment later, back taps the topmost backdrop.
        const visible = (el) => el.getClientRects().length > 0;
        const dialog = [...document.querySelectorAll('[aria-modal="true"], [role="dialog"]')].filter(visible).pop();
        const tapBackdrop = () => {
            const backdrop = [...document.querySelectorAll('.fixed.inset-0')]
                .filter((el) => visible(el) && getComputedStyle(el).pointerEvents !== 'none' && Number(getComputedStyle(el).zIndex) >= 40)
                .pop();
            if (!backdrop) return false;
            backdrop.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
            backdrop.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
            return true;
        };
        if (dialog) {
            const target = document.activeElement && document.activeElement !== document.body ? document.activeElement : document;
            target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true, cancelable: true }));
            // Still there and nothing to tap (a page drawn as a dialog): back is a plain back.
            setTimeout(() => { if (dialog.isConnected && visible(dialog) && !tapBackdrop()) goBack(canGoBack); }, 80);
            return;
        }
        if (tapBackdrop()) return;
        goBack(canGoBack);
    });
    const origin = window.location.origin;
    document.addEventListener('click', (event) => {
        const a = event.target?.closest?.('a[href]');
        if (!a || event.defaultPrevented) return;
        const href = a.getAttribute('href');
        if (a.target === '_blank' || isExternalLink(href, origin)) {
            event.preventDefault();
            Browser.open({ url: new URL(href, origin).toString() }).catch(() => {});
        }
    }, true);
    const open = window.open.bind(window);
    window.open = (url, target, features) => {
        if (url && (target === '_blank' || isExternalLink(String(url), origin))) {
            Browser.open({ url: new URL(String(url), origin).toString() }).catch(() => {});
            return null;
        }
        return open(url, target, features);
    };
}
