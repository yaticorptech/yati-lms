'use strict';

Object.defineProperty(exports, '__esModule', { value: true });

var core = require('@capacitor/core');

/** The web (and iOS) stand-in: the browser cannot read phone-wide usage, so every call is a safe no-op. */
class WellbeingWeb extends core.WebPlugin {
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

const Wellbeing = core.registerPlugin('Wellbeing', {
    web: () => Promise.resolve().then(() => new WellbeingWeb()),
});

exports.Wellbeing = Wellbeing;
exports.WellbeingWeb = WellbeingWeb;
