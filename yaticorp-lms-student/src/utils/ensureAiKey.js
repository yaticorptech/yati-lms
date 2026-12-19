/**
 * Before Career Path is built (2026-12-18, the user: "when user clicks on building career path give a popup to enter
 * the Gemini key, if there is no key, otherwise proceed"): resolves true when the student already has their own key
 * (or is on a demo card, which runs on the platform's), or saves one in the popup now; false when they close it.
 * The popup is the app-wide one (components/GeminiExhaustedDialog), opened by AI_KEY_ASK_EVENT.
 */
import api from './api';
import { AI_KEY_ASK_EVENT } from './aiExhausted';

export const ensureAiKey = async (code = 'before-build') => {
    try {
        const { data } = await api.get('/user/ai-key');
        if (data?.hasKey || data?.fullAccess) return true;
    } catch {
        return true; // cannot tell: build as before, and the server says if a key is needed
    }
    return new Promise((resolve) => {
        window.dispatchEvent(new CustomEvent(AI_KEY_ASK_EVENT, { detail: { code, resolve } }));
    });
};
