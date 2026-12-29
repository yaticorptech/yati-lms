/**
 * Multilingo's voices, for the super admin (2026-12-23): each language's voice engine and whether a native speaker
 * has approved how it sounds, and the pronunciation dictionary — words a voice says wrongly, with how to say them.
 * A correction changes only what the voice is given; the lesson's text stays as written.
 */
import React, { useCallback, useEffect, useState } from 'react';
import api from '../../utils/api';
import { Volume2, BookA, Plus, Trash2, Search, RefreshCw, Pencil, X } from 'lucide-react';
import { errorOf } from './shared';

const ENGINE = { kokoro: 'Kokoro', parler: 'Indic Parler-TTS', piper: 'Piper' };
const TONE = {
    ready: 'bg-emerald-50 text-emerald-700', 'device voice': 'bg-slate-100 text-slate-600',
    'engine not answering': 'bg-amber-50 text-amber-700', 'engine not set up': 'bg-amber-50 text-amber-700', 'engine does not offer it': 'bg-rose-50 text-rose-700'
};
const REVIEW = [['pending', 'Not reviewed'], ['approved', 'Approved'], ['issues', 'Has issues']];
const BLANK = { lang: '', word: '', say: '', ipa: '', note: '' };

export default function PronunciationPanel() {
    const [caps, setCaps] = useState(null);
    const [entries, setEntries] = useState([]);
    const [lang, setLang] = useState('');
    const [form, setForm] = useState(BLANK);
    const [editing, setEditing] = useState(null);
    const [preview, setPreview] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [loadError, setLoadError] = useState('');

    const loadCaps = useCallback(() => api.get('/tts/admin/capabilities').then((r) => { setCaps(r.data); setLoadError(''); }).catch((e) => setLoadError(errorOf(e, 'Could not load the voices.'))), []);
    const loadEntries = useCallback(() => api.get('/tts/admin/pronunciations', { params: lang ? { lang } : {} }).then((r) => setEntries(r.data.entries || [])).catch((e) => setLoadError(errorOf(e, 'Could not load the dictionary.'))), [lang]);
    useEffect(() => { loadCaps(); }, [loadCaps]);
    useEffect(() => { loadEntries(); }, [loadEntries]);

    const nameOf = (code) => caps?.languages.find((l) => l.code === code)?.name || code;
    const setReview = (code, status) => api.put(`/tts/admin/reviews/${code}`, { status }).then(loadCaps).catch((e) => setLoadError(errorOf(e)));

    const check = () => {
        if (!form.lang || !form.word.trim()) { setError('Choose the language and write the word.'); return; }
        setError('');
        api.post('/tts/admin/pronunciations/preview', { text: form.word, lang: form.lang }).then((r) => setPreview(r.data)).catch((e) => setError(errorOf(e)));
    };
    const save = (e) => {
        e.preventDefault();
        setBusy(true); setError('');
        const call = editing ? api.put(`/tts/admin/pronunciations/${editing}`, form) : api.post('/tts/admin/pronunciations', form);
        call.then(() => { setForm({ ...BLANK, lang: form.lang }); setEditing(null); setPreview(null); return Promise.all([loadEntries(), loadCaps()]); })
            .catch((err) => setError(errorOf(err))).finally(() => setBusy(false));
    };
    const edit = (en) => { setEditing(en._id); setForm({ lang: en.lang, word: en.word, say: en.say || '', ipa: en.ipa || '', note: en.note || '' }); setPreview(null); setError(''); };
    const remove = (en) => {
        if (!window.confirm(`Remove the correction for "${en.word}"? The voice will say it as written again.`)) return;
        api.delete(`/tts/admin/pronunciations/${en._id}`).then(() => Promise.all([loadEntries(), loadCaps()])).catch((err) => setLoadError(errorOf(err)));
    };

    const field = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500';
    return (
        <div className="space-y-6" data-pronunciation-panel>
            {loadError && <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">{loadError}</p>}

            <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-4 sm:px-6">
                    <div>
                        <h2 className="flex items-center gap-2 font-semibold text-slate-900"><Volume2 size={16} className="text-slate-400" /> Voices by language</h2>
                        <p className="mt-0.5 text-xs text-slate-500">Which engine reads each language, as its running service reports. &ldquo;Sounds right&rdquo; is a native speaker&rsquo;s verdict: no program can check pronunciation.</p>
                    </div>
                    <button type="button" onClick={loadCaps} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"><RefreshCw size={13} /> Refresh</button>
                </div>
                {!caps ? <p className="px-6 py-8 text-center text-sm text-slate-400">Loading…</p> : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[640px] text-left text-sm">
                            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                                <tr><th className="px-4 py-2.5 sm:px-6">Language</th><th className="px-4 py-2.5">Voice engine</th><th className="px-4 py-2.5">Audio</th><th className="px-4 py-2.5 text-right">Corrections</th><th className="px-4 py-2.5 sm:px-6">Sounds right?</th></tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {caps.languages.map((l) => (
                                    <tr key={l.code}>
                                        <td className="px-4 py-2.5 font-semibold text-slate-800 sm:px-6">{l.name} <span className="font-normal text-slate-400">({l.code})</span></td>
                                        <td className="px-4 py-2.5 text-slate-600">{l.engines.length ? l.engines.map((e) => ENGINE[e.engine] || e.engine).join(', then ') : 'Device voice'}</td>
                                        <td className="px-4 py-2.5"><span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${TONE[l.generation] || TONE['device voice']}`}>{l.generation}</span></td>
                                        <td className="px-4 py-2.5 text-right tabular-nums text-slate-700">{l.dictionaryEntries}</td>
                                        <td className="px-4 py-2.5 sm:px-6">
                                            <select value={l.review.status} onChange={(e) => setReview(l.code, e.target.value)} aria-label={`Review of ${l.name}`} className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700">
                                                {REVIEW.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                                            </select>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
                {caps && (
                    <p className="border-t border-slate-100 px-4 py-3 text-xs text-slate-500 sm:px-6">
                        Numbers, money and dates written out before reading: {caps.textProcessing.on ? 'on' : 'off'}. Clips kept in cloud storage (R2): {caps.r2 ? 'on' : 'off — not set up on this server'}.
                    </p>
                )}
            </div>

            <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
                <h2 className="flex items-center gap-2 font-semibold text-slate-900"><BookA size={16} className="text-slate-400" /> Pronunciation dictionary</h2>
                <p className="mt-0.5 text-xs text-slate-500">A word the voice says wrongly, and how to write it so it is said right. Students still see the word as it is written in the lesson; its audio is made again by itself.</p>

                <form onSubmit={save} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <label className="text-xs font-semibold text-slate-600">Language
                        <select value={form.lang} onChange={(e) => { setForm({ ...form, lang: e.target.value }); setPreview(null); }} className={`${field} mt-1`} required>
                            <option value="">Choose…</option>
                            {(caps?.languages || []).filter((l) => l.engines.length).map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
                        </select>
                    </label>
                    <label className="text-xs font-semibold text-slate-600">Word, as written in lessons
                        <input value={form.word} onChange={(e) => { setForm({ ...form, word: e.target.value }); setPreview(null); }} className={`${field} mt-1`} placeholder="Bengaluru" maxLength={80} required />
                    </label>
                    <label className="text-xs font-semibold text-slate-600">Say it as
                        <input value={form.say} onChange={(e) => setForm({ ...form, say: e.target.value })} className={`${field} mt-1`} placeholder="Ben-ga-loo-roo" maxLength={160} required />
                    </label>
                    <label className="text-xs font-semibold text-slate-600">Note (optional)
                        <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} className={`${field} mt-1`} placeholder="Why, or who asked" maxLength={300} />
                    </label>
                    <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-4">
                        <button type="submit" disabled={busy} className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"><Plus size={15} /> {editing ? 'Save changes' : 'Add correction'}</button>
                        <button type="button" onClick={check} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"><Search size={15} /> How is it read now?</button>
                        {editing && <button type="button" onClick={() => { setEditing(null); setForm({ ...BLANK, lang: form.lang }); setError(''); }} className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-slate-500 hover:bg-slate-50"><X size={15} /> Cancel</button>}
                        {error && <p className="text-sm font-medium text-rose-700" role="alert">{error}</p>}
                    </div>
                </form>

                {preview && (
                    <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
                        <p><span className="font-semibold">Sounds (IPA, for reference):</span> {preview.ipa || 'not available for this language'}</p>
                        {preview.engines.map((e) => <p key={e.engine} className="mt-1"><span className="font-semibold">{ENGINE[e.engine] || e.engine} is given:</span> {e.given}{e.changed ? '' : ' (as written)'}</p>)}
                    </div>
                )}

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm font-semibold text-slate-700">{entries.length} correction{entries.length === 1 ? '' : 's'}</p>
                    <select value={lang} onChange={(e) => setLang(e.target.value)} aria-label="Show a language" className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-semibold text-slate-700">
                        <option value="">All languages</option>
                        {(caps?.languages || []).filter((l) => l.engines.length).map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
                    </select>
                </div>
                {entries.length === 0 ? <p className="py-6 text-center text-sm text-slate-400">No corrections yet. Add a word a voice says wrongly.</p> : (
                    <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">
                        {entries.map((en) => (
                            <li key={en._id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2.5 text-sm">
                                <span className="w-24 shrink-0 text-xs font-semibold text-slate-500">{nameOf(en.lang)}</span>
                                <span className="min-w-0 flex-1 text-slate-800"><span className="font-semibold">{en.word}</span> <span className="text-slate-400">→</span> {en.say || Object.values(en.engines || {}).filter(Boolean).join(' / ')}{en.note && <span className="ml-2 text-xs text-slate-400">{en.note}</span>}</span>
                                <button type="button" onClick={() => edit(en)} aria-label={`Edit ${en.word}`} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"><Pencil size={15} /></button>
                                <button type="button" onClick={() => remove(en)} aria-label={`Remove ${en.word}`} className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"><Trash2 size={15} /></button>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </div>
    );
}
