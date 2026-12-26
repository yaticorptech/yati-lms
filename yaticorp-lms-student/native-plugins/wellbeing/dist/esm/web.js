import { WebPlugin } from '@capacitor/core';
/** The web (and iOS) stand-in: the browser cannot read phone-wide usage, so every call is a safe no-op. */
export class WellbeingWeb extends WebPlugin {
    async isSupported() {
        return { supported: false };
    }
    async checkPermission() {
        return { granted: false };
    }
    async requestPermission() {
        return { granted: false };
    }
    async collect() {
        return { days: [], active: null, device: '', appVersion: '' };
    }
    async start() {
        /* no-op */
    }
    async stop() {
        /* no-op */
    }
}
