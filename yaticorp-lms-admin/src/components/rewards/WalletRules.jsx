/**
 * Wallet rules: what a feature costs from a student's wallet balance (moved here from Rewards → Reward rules,
 * 2026-12-22, the user: "wallet rules only inside Wallet recharge"). The Global Quiz's start price is set on the
 * Global Quiz page, so it is neither listed nor sent here. The starting credit (the opening wallet balance a new
 * student claims with their AI Passport) moved here too, 2026-12-22.
 */
import React, { useEffect, useState } from 'react';
import { Wallet, Gift, Search, Save, Loader2, CheckCircle2, XCircle, X } from 'lucide-react';
import api from '../../utils/api';
import RuleList from './RuleList';
import { WALLET_GROUPS } from './walletGroups';

const INPUT = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/40';
const ELSEWHERE = ['start_global_quiz'];

export default function WalletRules() {
    const [rules, setRules] = useState(null);
    const [saved, setSaved] = useState('{}');
    const [currency, setCurrency] = useState('INR');
    const [credit, setCredit] = useState('0');
    const [creditSaved, setCreditSaved] = useState('0');
    const [query, setQuery] = useState('');
    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState(null);
    const [failed, setFailed] = useState(false);

    const load = () => {
        setFailed(false);
        api.get('/rewards/admin/config')
            .then((r) => {
                const w = Object.fromEntries(Object.entries(r.data.walletRules || {}).filter(([k]) => !ELSEWHERE.includes(k)));
                setRules(w); setSaved(JSON.stringify(w)); setCurrency(r.data.conversion?.currency || 'INR');
                const c = String(r.data.startingCredit ?? 0); setCredit(c); setCreditSaved(c);
            })
            .catch(() => setFailed(true));
    };
    useEffect(load, []);

    if (failed) {
        return (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
                <p className="font-semibold text-rose-800">Could not load the wallet rules.</p>
                <button type="button" onClick={load} className="mt-3 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700">Try again</button>
            </div>
        );
    }
    if (!rules) return <div className="h-64 animate-pulse rounded-2xl bg-slate-100" />;

    const was = JSON.parse(saved);
    const creditDirty = credit !== creditSaved;
    const dirty = JSON.stringify(rules) !== saved || creditDirty;
    const save = async () => {
        setBusy(true); setMsg(null);
        try {
            const r = await api.put('/rewards/admin/config', { walletRules: rules, ...(creditDirty ? { startingCredit: Number(credit || 0) } : {}) });
            const c = String(r.data.startingCredit ?? 0); setCredit(c); setCreditSaved(c);
            const w = Object.fromEntries(Object.entries(r.data.walletRules || {}).filter(([k]) => !ELSEWHERE.includes(k)));
            setRules(w); setSaved(JSON.stringify(w));
            setMsg({ kind: 'ok', text: 'Wallet rules saved. They apply to every student from the next use.' });
        } catch (e) { setMsg({ kind: 'error', text: e.response?.data?.message || "That didn't save. Please try again." }); }
        finally { setBusy(false); }
    };
    const saveBar = (
        <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-2">
            <span className="flex items-center gap-1.5 text-xs font-semibold">
                {dirty
                    ? <><span className="h-1.5 w-1.5 rounded-full bg-amber-500" /><span className="text-amber-700">Unsaved changes</span></>
                    : <><CheckCircle2 size={13} className="text-emerald-500" /><span className="text-slate-400">All changes saved</span></>}
            </span>
            {dirty && <button type="button" onClick={() => { setRules(JSON.parse(saved)); setCredit(creditSaved); setMsg(null); }} disabled={busy} className="rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-500 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50">Discard</button>}
            <button type="button" onClick={save} disabled={busy || !dirty}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none">
                {busy ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />} Save
            </button>
        </div>
    );

    return (
        <div className="space-y-4">
            {msg && (
                <div className={`flex items-start gap-2 rounded-xl border p-3 text-sm font-medium ${msg.kind === 'error' ? 'border-red-200 bg-red-50 text-red-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'}`}>
                    {msg.kind === 'error' ? <XCircle size={16} className="mt-0.5 shrink-0" /> : <CheckCircle2 size={16} className="mt-0.5 shrink-0" />}
                    <span className="min-w-0 flex-1">{msg.text}</span>
                    <button type="button" onClick={() => setMsg(null)} className="shrink-0" aria-label="Close"><X size={14} /></button>
                </div>
            )}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-wrap items-start gap-3 border-b border-slate-100 bg-slate-50 p-4 sm:p-5 lg:flex-nowrap lg:items-center">
                    <div className="shrink-0 rounded-lg bg-emerald-100 p-2 text-emerald-600"><Wallet size={18} /></div>
                    <div className="min-w-0 flex-1">
                        <h2 className="font-bold text-slate-800">Wallet rules</h2>
                        <p className="text-xs text-slate-500">What a feature costs from the student's wallet balance. 0 = free. Students are asked before anything is taken; a short balance is refused, and a feature that fails is refunded.</p>
                    </div>
                    <div className="basis-full lg:basis-auto lg:shrink-0">{saveBar}</div>
                </div>
                <div className="border-b border-slate-100 p-4 sm:p-5">
                    <div className="flex items-start gap-3">
                        <div className="shrink-0 rounded-lg bg-emerald-100 p-2 text-emerald-600"><Gift size={16} /></div>
                        <div className="min-w-0 flex-1">
                            <h3 className="font-bold text-slate-800">Starting credit</h3>
                            <p className="text-xs text-slate-500">The opening wallet balance, given once to each new student when they scan their AI Passport. It pays for courses and the features below.</p>
                            <div className="mt-3 max-w-xs">
                                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">Amount ({currency})</label>
                                <input type="text" inputMode="numeric" pattern="[0-9]*" value={credit} onChange={(e) => setCredit(e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, ''))} className={INPUT} placeholder="0" />
                            </div>
                            <p className="mt-2 text-[11px] text-slate-500">A change applies to students who claim it after it; credits already given stay as they are. 0 = no starting credit.</p>
                        </div>
                    </div>
                </div>
                <div className="p-4 sm:p-5">
                    <div className="relative mb-4 max-w-sm">
                        <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search wallet rules…" aria-label="Search the wallet rules" className={`${INPUT} pl-9`} />
                    </div>
                    <RuleList groups={WALLET_GROUPS} values={rules} saved={was} query={query} prefix={currency === 'INR' ? '₹' : currency}
                        onSet={(k, v) => setRules((r) => ({ ...r, [k]: v }))} addLabel="Add wallet rule" />
                    <p className="mt-4 text-[11px] leading-snug text-slate-500">The price to start the Global Quiz is set on the Global Quiz page (Quiz rules).</p>
                </div>
                <div className="border-t border-slate-100 bg-slate-50 px-4 py-3 sm:px-5">{saveBar}</div>
            </div>
        </div>
    );
}
