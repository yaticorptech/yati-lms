/**
 * Where Google sends the Android/iOS app's "Continue with Google" back to (2026-12-10).
 *
 * Google refuses to sign in inside an app's web view, so the app opens Google in the
 * system browser with this page as the redirect. Google lands here with
 * #access_token=…&state=… (or ?error=…); this page only passes that on to the app
 * through its own URL scheme, and the app finishes the sign-in itself
 * (influencer/GoogleButton.jsx). Nothing is stored or sent from here.
 */
import { useEffect, useMemo } from 'react';
import { APP_RETURN_URL } from '../native/googleReturn';

export default function AppGoogleReturn() {
    const target = useMemo(() => {
        const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
        new URLSearchParams(window.location.search).forEach((v, k) => { if (!params.has(k)) params.set(k, v); });
        if (!params.get('state')) return '';
        return `${APP_RETURN_URL}#${params.toString()}`;
    }, []);

    useEffect(() => { if (target) window.location.replace(target); }, [target]);

    return (
        <main className="flex min-h-[100dvh] items-center justify-center bg-slate-950 px-6 text-center">
            <div className="w-full max-w-sm rounded-2xl bg-white/[0.04] p-7 ring-1 ring-white/10">
                <h1 className="text-lg font-semibold text-white">{target ? 'Taking you back to the app…' : 'Nothing to continue here'}</h1>
                <p className="mt-2 text-sm text-slate-400">
                    {target ? 'If the YATICORPX3 app does not open by itself, tap the button below.' : 'Open the YATICORPX3 app and tap Continue with Google again.'}
                </p>
                {target && (
                    <a href={target}
                        className="mt-6 inline-flex w-full items-center justify-center rounded-xl bg-white px-4 py-3.5 text-sm font-semibold text-slate-900 transition hover:bg-slate-100 focus:outline-none focus-visible:ring-4 focus-visible:ring-white/30">
                        Return to the app
                    </a>
                )}
            </div>
        </main>
    );
}
