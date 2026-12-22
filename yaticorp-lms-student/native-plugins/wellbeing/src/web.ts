import { WebPlugin } from '@capacitor/core';

import type { WellbeingPlugin, CollectResult } from './definitions';

/** The web (and iOS) stand-in: the browser cannot read phone-wide usage, so every call is a safe no-op. */
export class WellbeingWeb extends WebPlugin implements WellbeingPlugin {
  async isSupported(): Promise<{ supported: boolean }> {
    return { supported: false };
  }
  async checkPermission(): Promise<{ granted: boolean }> {
    return { granted: false };
  }
  async requestPermission(): Promise<{ granted: boolean }> {
    return { granted: false };
  }
  async collect(): Promise<CollectResult> {
    return { days: [], active: null, device: '', appVersion: '' };
  }
  async start(): Promise<void> {
    /* no-op */
  }
  async stop(): Promise<void> {
    /* no-op */
  }
}
