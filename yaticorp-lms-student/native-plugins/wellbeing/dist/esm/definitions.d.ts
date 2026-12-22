export interface WellbeingApp {
    name: string;
    pkg: string;
    min: number;
    category: 'social' | 'games' | 'learning' | 'video' | 'communication' | 'other';
}
export interface WellbeingDay {
    day: string;
    screenTimeMin: number;
    unlocks: number;
    nightMin: number;
    firstUse: string;
    lastUse: string;
    apps: WellbeingApp[];
}
export interface CollectResult {
    days: WellbeingDay[];
    active: {
        app: string;
        at: number;
    } | null;
    device: string;
    appVersion: string;
}
export interface WellbeingPlugin {
    isSupported(): Promise<{
        supported: boolean;
    }>;
    checkPermission(): Promise<{
        granted: boolean;
    }>;
    requestPermission(): Promise<{
        granted: boolean;
    }>;
    collect(options?: {
        days?: number;
    }): Promise<CollectResult>;
    start(options: {
        endpoint: string;
        token: string;
        everyMinutes?: number;
    }): Promise<void>;
    stop(): Promise<void>;
}
