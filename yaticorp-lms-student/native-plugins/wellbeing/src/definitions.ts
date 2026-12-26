export interface WellbeingApp {
  name: string;
  pkg: string;
  min: number;
  category: 'social' | 'games' | 'learning' | 'video' | 'communication' | 'other';
}

export interface WellbeingDay {
  /** YYYY-MM-DD, the phone's local day. */
  day: string;
  screenTimeMin: number;
  unlocks: number;
  /** Minutes used after 23:00 local. */
  nightMin: number;
  /** "07:40" local, or "". */
  firstUse: string;
  lastUse: string;
  apps: WellbeingApp[];
}

export interface CollectResult {
  days: WellbeingDay[];
  /** The app in use at the moment of collection, for a near-live "last active". */
  active: { app: string; at: number } | null;
  device: string;
  appVersion: string;
}

export interface WellbeingPlugin {
  /** True only on Android, where usage stats exist. */
  isSupported(): Promise<{ supported: boolean }>;
  /** Whether the student has granted "Usage access" to this app. */
  checkPermission(): Promise<{ granted: boolean }>;
  /** Opens the system "Usage access" settings screen. Returns the state after the user comes back. */
  requestPermission(): Promise<{ granted: boolean }>;
  /** Reads the last `days` days (default 7) of usage, ready to POST to /api/wellbeing/sync. */
  collect(options?: { days?: number }): Promise<CollectResult>;
  /** Enqueues a background sync (WorkManager) that collects and POSTs to `endpoint` with `token`. */
  start(options: { endpoint: string; token: string; everyMinutes?: number }): Promise<void>;
  /** Cancels the background sync. Does not revoke the permission. */
  stop(): Promise<void>;
}
