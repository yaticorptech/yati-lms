/**
 * /influencer-google (2026-12-09): the website page the mobile app opens in the phone's browser, because Google
 * refuses to sign in inside an app's web view. The influencer signs in with Google here; the answer goes to the
 * server under the app's one-time hand-off (#h=… in the address), and the app, waiting for it, carries on.
 */
import { useState } from 'react';
import { CheckCircle2, Loader2, Smartphone } from 'lucide-react';
import influencerApi from './influencerSession';
import { googleAccessToken, googleError } from './GoogleButton';

const handoffId = () => new URLSearchParams(window.location.hash.replace(/^#/, '')).get('h') || '';

export default function InfluencerGoogleHandoff() {
    const [id] = useState(handoffId);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [done, setDone] = useState(null);

    const go = async () => {
        setBusy(true); setError('');
        try {
            const accessToken = await googleAccessToken();
            const { data } = await influencerApi.post(`/auth/handoff/${encodeURIComponent(id)}/complete`, { accessToken });
            setDone(data);
        } catch (e) { setError(googleError(e)); }
        finally { setBusy(false); }
    };

    return (
        <div className="flex min-h-screen items-center justify-center bg-slate-950 p-5 text-white">
            <div className="w-full max-w-sm rounded-3xl border border-white/10 bg-white/[0.04] p-6 text-center shadow-2xl">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-300"><Smartphone size={24} /></span>
                <h1 className="mt-4 text-xl font-black">YATICORPX3 creator sign-in</h1>
                {!id ? (
                    <p className="mt-3 text-sm text-slate-300">Open this page from the YATICORPX3 app: tap <b>Continue with Google</b> there.</p>
                ) : done ? (
                    <>
                        <CheckCircle2 className="mx-auto mt-5 text-emerald-400" size={40} />
                        <p className="mt-3 font-bold">{done.needsRegistration ? 'Google account confirmed.' : 'You are signed in.'}</p>
                        <p className="mt-1 text-sm text-slate-300">
                            {done.needsRegistration ? 'Go back to the YATICORPX3 app to finish creating your account.' : 'Go back to the YATICORPX3 app — it carries on by itself.'}
                        </p>
                    </>
                ) : (
                    <>
                        <p className="mt-2 text-sm text-slate-300">Sign in with Google to continue in the app.</p>
                        <button type="button" onClick={go} disabled={busy}
                            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-3.5 text-sm font-semibold text-slate-800 disabled:opacity-70">
                            {busy ? <><Loader2 size={18} className="animate-spin" /> Waiting for Google…</> : 'Continue with Google'}
                        </button>
                        {error && <p role="alert" className="mt-3 text-sm text-rose-300">{error}</p>}
                    </>
                )}
            </div>
        </div>
    );
}
