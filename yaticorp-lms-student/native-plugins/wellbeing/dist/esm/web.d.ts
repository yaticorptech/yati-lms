import { WebPlugin } from '@capacitor/core';
import type { WellbeingPlugin, CollectResult } from './definitions';
export declare class WellbeingWeb extends WebPlugin implements WellbeingPlugin {
    isSupported(): Promise<{
        supported: boolean;
    }>;
    checkPermission(): Promise<{
        granted: boolean;
    }>;
    requestPermission(): Promise<{
        granted: boolean;
    }>;
    collect(): Promise<CollectResult>;
    start(): Promise<void>;
    stop(): Promise<void>;
}
