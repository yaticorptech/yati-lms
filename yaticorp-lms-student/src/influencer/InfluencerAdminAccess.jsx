/**
 * Where a super admin lands after pressing "Open dashboard" on the admin Creators page (2026-12-16) — the
 * influencer's twin of pages/AdminAccess.jsx and teacher/pages/TeacherAdminAccess.jsx.
 *
 * The one-time code comes in the URL fragment (never sent to a server), is taken out of the address bar at once
 * and traded with the server (POST /api/influencer/auth/admin-access/exchange) for a two-hour session on the
 * creator's portal. That session can read and not change. It is saved like an influencer sign-in, marked as an
 * administrator's visit (the portal shows a banner with Exit), and the portal opens.
 *
 * If a creator is signed in on this browser as someone else, they are asked first: the admin may be on a shared machine.
 */
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import influencerApi, { forgetInfluencer, readInfluencer, readInfluencerAdminView, INFLUENCER_ADMIN_VIEW, INFLUENCER_DATA, INFLUENCER_TOKEN } from './influencerSession';
import { forgetStudent } from '../utils/sessionExpiry';
import { forgetTeacher } from '../teacher/teacherSession';
import { forgetParent } from '../parent/parentSession';

const readCode = () => {
    const match = window.location.hash.match(/(?:^#|&)code=([^&]+)/);
    if (!match) return null;
    try { return decodeURIComponent(match[1]); } catch { return null; }
};

// One exchange per code: development mode runs the effect twice, and a code works once.
const exchanges = new Map();
const exchange = (code) => {
    if (!exchanges.has(code)) exchanges.set(code, influencerApi.post('/auth/admin-access/exchange', { code }).then((r) => r.data));
    return exchanges.get(code);
};

/** A creator's own sign-in in this browser (not an administrator's visit), if any. */
const signedInCreator = () => (readInfluencerAdminView() ? null : readInfluencer());

const open = (data) => {
    const { viewedBy, token, ...creator } = data;
    forgetStudent();
    forgetTeacher();
    forgetParent();
    forgetInfluencer();
    localStorage.setItem(INFLUENCER_TOKEN, token);
    localStorage.setItem(INFLUENCER_DATA, JSON.stringify(creator));
    localStorage.setItem(INFLUENCER_ADMIN_VIEW, JSON.stringify({ by: viewedBy || 'Super Admin', name: creator.name }));
    window.location.replace('/influencer');
};

export default function InfluencerAdminAccess() {
    const [code] = useState(readCode);
    const [problem, setProblem] = useState(code ? '' : 'missing');
    const [asking, setAsking] = useState(null);

    useEffect(() => {
        window.history.replaceState(null, '', window.location.pathname);
        if (!code) return undefined;
        let alive = true;
        exchange(code)
            .then((data) => {
                if (!alive) return;
                const current = signedInCreator();
                if (current?._id && String(current._id) !== String(data._id)) { setAsking({ data, current }); return; }
                open(data);
            })
            .catch((err) => {
                if (!alive) return;
                setProblem(err.response?.data?.message
                    || (!err.response ? 'Could not reach the server. Check your connection, then press Open dashboard again.' : 'missing'));
            });
        return () => { alive = false; };
    }, [code]);

    if (asking) {
        const { data, current } = asking;
        return (
            <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
                <div role="dialog" aria-modal="true" aria-labelledby="creator-access-title" className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xl">
                    <h1 id="creator-access-title" className="text-lg font-bold text-slate-800">Switch to {data.name}?</h1>
                    <p className="mt-2 text-sm text-slate-600">
                        This browser is signed in as <span className="font-semibold">{current.name || 'another creator'}</span>.
                        Opening {data.name}&apos;s dashboard will sign them out here.
                    </p>
                    <div className="mt-5 flex flex-col gap-2 sm:flex-row-reverse">
                        <button type="button" onClick={() => open(data)} className="flex-1 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-indigo-700">
                            Open {data.name}&apos;s dashboard
                        </button>
                        <button type="button" onClick={() => window.location.replace('/influencer')} className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50">
                            Keep {current.name || 'them'} signed in
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    if (!problem) return <div role="status" className="flex min-h-screen items-center justify-center text-slate-500">Opening the creator&apos;s dashboard…</div>;
    return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
            <p className="font-bold text-slate-800">This link could not be opened.</p>
            <p role="alert" className="text-sm text-slate-500">{problem === 'missing' ? 'Go back to the admin panel and press Open dashboard again.' : problem}</p>
            <Link to="/influencer/login" className="text-sm font-semibold text-indigo-600">Go to sign in</Link>
        </div>
    );
}
