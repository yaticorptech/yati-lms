/**
 * One list of reward rules (XP or wallet prices), shared by Rewards → Reward rules (XP) and Wallet recharge (wallet
 * rules) since 2026-12-22.
 */
import React, { useState } from 'react';
import { Plus, ChevronUp, ChevronDown, X } from 'lucide-react';
import Select from '../Select';

const INPUT = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/40';
const LABEL = 'mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500';
const BTN2 = 'inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50';
const num = (n) => Number(n || 0).toLocaleString('en-IN');

/**
 * The rules in force, by group: one row each — what it is on the left, the
 * amount on the right ("points" after a wallet price, XP after XP), and a
 * Clear button that sets it to 0 (2026-11-05: no delete — a rule is kept and
 * cleared, so it can be given an amount again in place). A value changed since the last save is ringed in amber with
 * what it was. `query` narrows the rows; "Add rule" offers any catalogued rule
 * not in force. Only hooks the server really has are in the catalogue, so an
 * added rule always does something.
 */
// Whole numbers only (2026-11-28, the user: no "0.5", and no "011" when typing over the 0): digits, no leading zeros.
const digits = (v) => String(v ?? '').replace(/\D/g, '').replace(/^0+(?=\d)/, '');
const whole = (v) => String(Math.max(0, Math.round(Number(v) || 0)));

export default function RuleList({ groups, values, saved = {}, query = '', prefix, suffix, onSet, addLabel }) {
    const [adding, setAdding] = useState(false);
    const [pick, setPick] = useState('');
    const [amount, setAmount] = useState('');
    // What is being typed in a rule's box, until it loses focus: an emptied box stays empty while typing and shows 0 after.
    const [drafts, setDrafts] = useState({});
    // The ▲▼ beside each box, and the arrow keys in it: one whole step, never below 0 (asked back 2026-11-28).
    const bump = (k, d) => {
        setDrafts((x) => { const rest = { ...x }; delete rest[k]; return rest; });
        onSet(k, Math.max(0, Math.round(Number(values[k]) || 0) + d));
    };
    const all = groups.flatMap((g) => g.rules.map(([k, label, , unearned]) => ({ k, label: unearned ? `${label} (not currently earned)` : label, group: g.title })));
    const missing = all.filter((r) => !(r.k in (values || {})));
    const q = query.trim().toLowerCase();
    const add = () => {
        if (!pick) return;
        onSet(pick, Math.max(0, Number(amount) || 0));
        setAdding(false); setPick(''); setAmount('');
    };
    const unit = (v) => (prefix ? `${prefix}${num(v)}` : `${num(v)}${suffix ? ` ${suffix}` : ''}`);
    const shownGroups = groups
        .map((g) => ({ ...g, live: g.rules.filter(([k, label, hint]) => k in (values || {}) && (!q || `${label} ${hint}`.toLowerCase().includes(q))) }))
        .filter((g) => g.live.length);
    return (
        <div className="space-y-5">
            {shownGroups.map((g) => {
                const { live } = g;
                return (
                    <div key={g.title}>
                        {groups.length > 1 && <p className="mb-2 flex items-center gap-2 text-xs font-black uppercase tracking-wider text-indigo-500">{g.title}<span className="rounded-full bg-indigo-50 px-1.5 py-px text-[10px] text-indigo-500">{live.length}</span></p>}
                        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                            {live.map(([k, label, hint, unearned]) => {
                                const changed = k in saved && Number(saved[k]) !== Number(values[k]);
                                const isNew = !(k in saved);
                                return (
                                    // A phone stacks the row: the rule across the full width,
                                    // the amount and the bin on a line of their own below it.
                                    <li key={k} className={`flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-3 sm:flex-nowrap sm:py-2.5 sm:px-4 ${unearned ? 'bg-amber-50/30' : ''}`}>
                                        <div className="min-w-0 basis-full sm:basis-auto sm:flex-1">
                                            <p className="text-sm font-semibold text-slate-800">
                                                {label}
                                                {isNew && <span className="ml-1.5 inline-block rounded-full bg-indigo-100 px-1.5 py-px align-middle text-[10px] font-bold text-indigo-700">New</span>}
                                                {unearned && <span className="ml-1.5 inline-block rounded-full bg-amber-100 px-1.5 py-px align-middle text-[10px] font-bold text-amber-700">Not currently earned</span>}
                                            </p>
                                            <p className="text-xs leading-snug text-slate-500">{hint}{unearned && <span className="block text-amber-700">{unearned}</span>}</p>
                                        </div>
                                        <div className="min-w-0 flex-1 sm:w-32 sm:flex-none">
                                            <div className="relative">
                                                {prefix && <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">{prefix}</span>}
                                                <input type="text" inputMode="numeric" pattern="[0-9]*" value={drafts[k] ?? whole(values[k])} aria-label={label}
                                                    onFocus={(e) => e.target.select()}
                                                    onChange={(e) => { const d = digits(e.target.value); setDrafts((x) => ({ ...x, [k]: d })); onSet(k, Number(d || 0)); }}
                                                    onBlur={() => setDrafts((x) => { const rest = { ...x }; delete rest[k]; return rest; })}
                                                    onKeyDown={(e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); bump(k, e.key === 'ArrowUp' ? 1 : -1); } }}
                                                    className={`w-full rounded-lg border bg-white py-2 text-sm font-semibold sm:py-1.5 sm:text-right tabular-nums text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 ${prefix ? 'pl-7 pr-8' : suffix ? `pl-2.5 ${suffix.length > 2 ? 'pr-[4.75rem]' : 'pr-14'}` : 'pl-2.5 pr-8'} ${changed ? 'border-amber-300 ring-2 ring-amber-200' : 'border-slate-200'}`} />
                                                {suffix && <span className="pointer-events-none absolute right-8 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400">{suffix}</span>}
                                                <span className="absolute right-1 top-1/2 flex -translate-y-1/2 flex-col overflow-hidden rounded-md border border-slate-200 bg-white">
                                                    <button type="button" tabIndex={-1} onClick={() => bump(k, 1)} aria-label={`Increase ${label}`} className="flex h-3.5 w-5 items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-800"><ChevronUp size={11} /></button>
                                                    <button type="button" tabIndex={-1} onClick={() => bump(k, -1)} disabled={!Number(values[k])} aria-label={`Decrease ${label}`} className="flex h-3.5 w-5 items-center justify-center border-t border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent"><ChevronDown size={11} /></button>
                                                </span>
                                            </div>
                                            {changed && <p className="mt-0.5 text-[10px] font-semibold text-amber-700 sm:text-right">was {unit(saved[k])}</p>}
                                        </div>
                                        <button type="button" onClick={() => onSet(k, 0)} disabled={!Number(values[k])}
                                            title={Number(values[k]) ? 'Set this rule to 0' : 'Already 0'} aria-label={`Clear ${label}`}
                                            className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1.5 text-xs font-bold text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-slate-400"><X size={13} /> Clear</button>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                );
            })}
            {q && !shownGroups.length && <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm italic text-slate-400">No rule matches “{query.trim()}”.</p>}
            {adding ? (
                <div className="flex flex-wrap items-end gap-2 rounded-xl border border-dashed border-indigo-200 bg-indigo-50/40 p-3">
                    <div className="min-w-[12rem] flex-1">
                        <label className={LABEL}>Rule</label>
                        <Select value={pick} onChange={(e) => setPick(e.target.value)} className={INPUT}>
                            <option value="">Choose…</option>
                            {/* The panel's Select reads <option>s only (no <optgroup>): the group is in the label. */}
                            {missing.map((r) => <option key={r.k} value={r.k}>{groups.length > 1 ? `${r.label} — ${r.group}` : r.label}</option>)}
                        </Select>
                    </div>
                    <div className="w-28">
                        <label className={LABEL}>{prefix ? `Amount (${prefix})` : 'XP'}</label>
                        <input type="text" inputMode="numeric" pattern="[0-9]*" value={amount} onChange={(e) => setAmount(digits(e.target.value))} className={INPUT} placeholder="0" />
                    </div>
                    <button type="button" onClick={add} disabled={!pick} className={BTN2}><Plus size={14} /> Add</button>
                    <button type="button" onClick={() => setAdding(false)} className="rounded-xl px-3 py-2 text-sm font-semibold text-slate-500 hover:text-slate-700">Cancel</button>
                </div>
            ) : (
                <div className="flex flex-wrap items-center gap-3">
                    <button type="button" onClick={() => setAdding(true)} disabled={!missing.length} className={BTN2} title={missing.length ? '' : 'Every available rule is already in use'}>
                        <Plus size={14} /> {addLabel}
                    </button>
                    {!missing.length && <p className="text-[11px] text-slate-400">Every available rule is in use.</p>}
                </div>
            )}
        </div>
    );
}

