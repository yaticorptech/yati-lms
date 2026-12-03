/**
 * Admin → Influencers → Products & resources (2026-11-25). The products approved influencers can promote, each
 * with the brief they must follow and the resources they can use: shared links (Drive folders, brand kits, reference videos), saved in the database.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Archive, Eye, EyeOff, FileText, Film, ImageIcon, ImagePlus, Link2, Loader2, Megaphone, Package, Paperclip, Pencil, Plus, Trash2, X, ExternalLink, FileSignature } from 'lucide-react';
import api from '../../utils/api';

const KIND = { image: [ImageIcon, 'text-sky-600 bg-sky-50'], video: [Film, 'text-violet-600 bg-violet-50'], document: [FileText, 'text-amber-600 bg-amber-50'], link: [Link2, 'text-emerald-600 bg-emerald-50'], file: [Paperclip, 'text-slate-600 bg-slate-100'] };
const input = 'block w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder-slate-400 focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-100';
const empty = { name: '', tagline: '', category: '', website: '', description: '', keyPoints: '', hashtags: '', active: true, cover: '' };

const readImage = (file) => new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
        const w = Math.min(1280, img.width), h = Math.round(img.height * (w / img.width));
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That image could not be read.')); };
    img.src = url;
});

function ProductForm({ product, onClose, onSaved }) {
    const [f, setF] = useState(() => product ? { ...empty, ...product, keyPoints: (product.keyPoints || []).join('\n') } : empty);
    const [cover, setCover] = useState(product?.cover || '');
    const [newCover, setNewCover] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const fileRef = useRef(null);
    const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
    const pick = async (e) => {
        const file = e.target.files?.[0]; e.target.value = '';
        if (!file) return;
        try { const d = await readImage(file); setCover(d); setNewCover(d); } catch (err) { setError(err.message); }
    };
    const save = async (e) => {
        e.preventDefault(); setError('');
        if (f.name.trim().length < 2) return setError('Enter the product name.');
        setBusy(true);
        try {
            const body = { ...f, keyPoints: f.keyPoints.split('\n'), ...(newCover ? { cover: newCover } : cover ? {} : { cover: '' }) };
            delete body.resources;
            const r = product ? await api.put(`/admin/influencer-campaigns/products/${product._id}`, body) : await api.post('/admin/influencer-campaigns/products', body);
            onSaved(r.data);
        } catch (err) { setError(err.response?.data?.message || 'Could not save the product.'); }
        finally { setBusy(false); }
    };
    return (
        <div className="fixed inset-0 z-[120] flex items-end justify-center bg-slate-900/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-6" onClick={onClose}>
            <form onSubmit={save} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="pf-title" className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
                <div className="flex items-center justify-between border-b border-slate-100 p-5">
                    <h2 id="pf-title" className="text-lg font-bold text-slate-900">{product ? 'Edit product' : 'New product'}</h2>
                    <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X size={18} /></button>
                </div>
                <div className="flex-1 space-y-5 overflow-y-auto p-5">
                    <button type="button" onClick={() => fileRef.current?.click()} className="group relative flex aspect-[16/6] w-full items-center justify-center overflow-hidden rounded-2xl border border-dashed border-slate-300 bg-slate-50 hover:border-indigo-300">
                        {cover ? <><img src={cover} alt="" className="h-full w-full object-cover" /><span className="absolute inset-0 flex items-center justify-center bg-black/50 text-sm font-semibold text-white opacity-0 transition group-hover:opacity-100">Change cover</span></>
                            : <span className="flex flex-col items-center gap-1 text-sm text-slate-500"><ImagePlus size={22} /> Cover image</span>}
                    </button>
                    {cover && <button type="button" onClick={() => { setCover(''); setNewCover(null); }} className="-mt-3 text-xs font-semibold text-rose-600 hover:underline">Remove cover</button>}
                    <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={pick} />
                    <div className="grid gap-4 sm:grid-cols-2">
                        <label className="block sm:col-span-2"><span className="mb-1.5 block text-sm font-semibold text-slate-700">Product name</span><input autoFocus value={f.name} onChange={set('name')} maxLength={100} className={input} placeholder="e.g. AI Passport" /></label>
                        <label className="block sm:col-span-2"><span className="mb-1.5 block text-sm font-semibold text-slate-700">Tagline</span><input value={f.tagline} onChange={set('tagline')} maxLength={160} className={input} placeholder="One line the influencer can say" /></label>
                        <label className="block"><span className="mb-1.5 block text-sm font-semibold text-slate-700">Category</span><input value={f.category} onChange={set('category')} maxLength={60} className={input} placeholder="Education" /></label>
                        <label className="block"><span className="mb-1.5 block text-sm font-semibold text-slate-700">Website</span><input value={f.website} onChange={set('website')} className={input} placeholder="yaticorp.com/product" /></label>
                    </div>
                    <label className="block"><span className="mb-1.5 block text-sm font-semibold text-slate-700">Description</span><textarea rows={4} value={f.description} onChange={set('description')} maxLength={4000} className={input} placeholder="What it is, who it is for, why it matters" /></label>
                    <label className="block"><span className="mb-1.5 block text-sm font-semibold text-slate-700">Must mention <span className="font-normal text-slate-400">(one per line)</span></span><textarea rows={3} value={f.keyPoints} onChange={set('keyPoints')} className={input} placeholder={'Free trial for 7 days\nUse code CREATOR10'} /></label>
                    <label className="block"><span className="mb-1.5 block text-sm font-semibold text-slate-700">Hashtags & tags</span><input value={f.hashtags} onChange={set('hashtags')} className={input} placeholder="#yaticorp #learnAI @yaticorp" /></label>
                    <label className="flex items-center gap-3 rounded-xl bg-slate-50 p-3 text-sm ring-1 ring-slate-200"><input type="checkbox" checked={f.active} onChange={set('active')} className="h-4 w-4 accent-indigo-600" /><span><b>Visible to influencers</b><span className="block text-xs text-slate-500">Hidden products can’t be chosen for new quotes.</span></span></label>
                    {error && <p role="alert" className="text-sm font-medium text-rose-600">{error}</p>}
                </div>
                <div className="flex justify-end gap-2 border-t border-slate-100 p-4">
                    <button type="button" onClick={onClose} className="rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100">Cancel</button>
                    <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-indigo-600/20 hover:bg-indigo-700 disabled:opacity-60">{busy && <Loader2 size={15} className="animate-spin" />} {product ? 'Save changes' : 'Create product'}</button>
                </div>
            </form>
        </div>
    );
}

const TYPES = [['link', 'Link'], ['image', 'Images'], ['video', 'Video'], ['document', 'Document'], ['file', 'Other']];

function Resources({ product, onChanged }) {
    const [kind, setKind] = useState('link');
    const [title, setTitle] = useState('');
    const [url, setUrl] = useState('');
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [removing, setRemoving] = useState('');
    const add = async (e) => {
        e.preventDefault(); setError('');
        if (!url.trim()) return setError('Paste a link.');
        setBusy(true);
        try {
            const r = await api.post(`/admin/influencer-campaigns/products/${product._id}/resources`, { kind, title, url: url.trim(), note });
            onChanged(r.data); setTitle(''); setUrl(''); setNote(''); setKind('link');
        } catch (err) { setError(err.response?.data?.message || 'Could not add the resource.'); }
        finally { setBusy(false); }
    };
    const remove = async (rid) => {
        if (!window.confirm('Remove this resource? Influencers will no longer see it.')) return;
        setRemoving(rid);
        try { onChanged((await api.delete(`/admin/influencer-campaigns/products/${product._id}/resources/${rid}`)).data); }
        catch (err) { setError(err.response?.data?.message || 'Could not remove it.'); }
        finally { setRemoving(''); }
    };
    return (
        <div className="border-t border-slate-100 bg-slate-50/60 p-4 sm:p-5">
            <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">Resources · {product.resources.length}</p>
            {product.resources.length > 0 && (
                <ul className="mb-4 grid gap-2 sm:grid-cols-2">
                    {product.resources.map((r) => {
                        const [I, cls] = KIND[r.kind] || KIND.file;
                        return (
                            <li key={r._id} className="flex items-center gap-3 rounded-xl bg-white p-2.5 ring-1 ring-slate-200">
                                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${cls}`}><I size={17} /></span>
                                <div className="min-w-0 flex-1">
                                    <a href={r.url} target="_blank" rel="noopener noreferrer" className="block truncate text-sm font-semibold text-slate-800 hover:text-indigo-600">{r.title}</a>
                                    <p className="truncate text-xs text-slate-400">{r.note || r.url.replace(/^https?:\/\/(www\.)?/, '')}</p>
                                </div>
                                <button type="button" onClick={() => remove(r._id)} disabled={removing === r._id} aria-label={`Remove ${r.title}`} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600">{removing === r._id ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}</button>
                            </li>
                        );
                    })}
                </ul>
            )}
            <form onSubmit={add} className="space-y-2 rounded-xl bg-white p-3 ring-1 ring-slate-200">
                <div className="grid gap-2 sm:grid-cols-[140px_1fr]">
                    <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Type" className={input}>
                        {TYPES.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
                    </select>
                    <input value={url} onChange={(e) => setUrl(e.target.value)} className={input} placeholder="https://drive.google.com/… or any shared link" aria-label="Link" />
                </div>
                <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                    <input value={title} onChange={(e) => setTitle(e.target.value)} className={input} placeholder="Title, e.g. Brand kit" aria-label="Title" maxLength={140} />
                    <input value={note} onChange={(e) => setNote(e.target.value)} className={input} placeholder="Note (optional)" aria-label="Note" maxLength={400} />
                    <button type="submit" disabled={busy} className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-60">{busy ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />} Add link</button>
                </div>
                {error && <p role="alert" className="text-sm font-medium text-rose-600">{error}</p>}
            </form>
        </div>
    );
}

export default function InfluencerProducts() {
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [editing, setEditing] = useState(null);   // null | 'new' | product
    const [openId, setOpenId] = useState(null);

    const load = useCallback(() => {
        setLoading(true); setError('');
        api.get('/admin/influencer-campaigns/products').then((r) => setProducts(r.data.products)).catch((e) => setError(e.response?.data?.message || 'Could not load products.')).finally(() => setLoading(false));
    }, []);
    useEffect(() => { load(); }, [load]);

    const upsert = (p) => setProducts((list) => (list.some((x) => x._id === p._id) ? list.map((x) => (x._id === p._id ? { ...x, ...p } : x)) : [{ ...p, quotes: 0 }, ...list]));
    const remove = async (p) => {
        if (!window.confirm(p.quotes ? `“${p.name}” has quotes, so it will be hidden instead of deleted. Continue?` : `Delete “${p.name}” and its resources?`)) return;
        try {
            const r = await api.delete(`/admin/influencer-campaigns/products/${p._id}`);
            if (r.data.hidden) upsert(r.data.product); else setProducts((l) => l.filter((x) => x._id !== p._id));
        } catch (e) { setError(e.response?.data?.message || 'Could not delete it.'); }
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-600"><Megaphone size={14} /> Influencers</p>
                    <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">Products & resources</h1>
                    <p className="mt-1 text-sm text-slate-500">What approved influencers can promote, the brief they follow and the links they can use.</p>
                </div>
                <button type="button" onClick={() => setEditing('new')} className="inline-flex items-center gap-2 self-start rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-indigo-600/20 hover:bg-indigo-700 sm:self-auto"><Plus size={16} /> New product</button>
            </div>
            {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
            {loading && !products.length ? <div className="flex justify-center py-20 text-slate-400"><Loader2 className="animate-spin" /></div>
                : !products.length ? (
                    <div className="rounded-2xl bg-white px-6 py-20 text-center ring-1 ring-slate-200">
                        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400"><Package size={22} /></span>
                        <p className="mt-4 font-semibold text-slate-800">No products yet</p>
                        <p className="mt-1 text-sm text-slate-500">Add the first product so approved influencers can quote for it.</p>
                        <button type="button" onClick={() => setEditing('new')} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-indigo-700"><Plus size={16} /> New product</button>
                    </div>
                ) : (
                    <div className="space-y-4">
                        {products.map((p) => (
                            <article key={p._id} className={`overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200 ${p.active ? '' : 'opacity-70'}`}>
                                <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
                                    <div className="h-24 w-full shrink-0 overflow-hidden rounded-xl bg-slate-100 sm:h-20 sm:w-32">{p.cover ? <img src={p.cover} alt="" className="h-full w-full object-cover" /> : <span className="flex h-full items-center justify-center text-slate-300"><Package size={24} /></span>}</div>
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h2 className="truncate text-base font-bold text-slate-900">{p.name}</h2>
                                            {p.active ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200"><Eye size={11} /> Visible</span>
                                                : <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200"><EyeOff size={11} /> Hidden</span>}
                                        </div>
                                        <p className="truncate text-sm text-slate-500">{p.tagline || p.description || '—'}</p>
                                        <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-slate-400">
                                            {p.category && <span>{p.category}</span>}<span>{p.resources.length} resource{p.resources.length === 1 ? '' : 's'}</span><span className="inline-flex items-center gap-1"><FileSignature size={11} /> {p.quotes} quote{p.quotes === 1 ? '' : 's'}</span>
                                            {p.website && <a href={p.website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-indigo-600 hover:underline">Website <ExternalLink size={10} /></a>}
                                        </p>
                                    </div>
                                    <div className="flex shrink-0 gap-2">
                                        <button type="button" onClick={() => setOpenId(openId === p._id ? null : p._id)} aria-expanded={openId === p._id} className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"><Paperclip size={15} /> Resources</button>
                                        <button type="button" onClick={() => setEditing(p)} aria-label={`Edit ${p.name}`} className="rounded-xl p-2 text-slate-500 ring-1 ring-slate-200 hover:bg-slate-50"><Pencil size={16} /></button>
                                        <button type="button" onClick={() => remove(p)} aria-label={`Delete ${p.name}`} className="rounded-xl p-2 text-rose-500 ring-1 ring-slate-200 hover:bg-rose-50">{p.quotes ? <Archive size={16} /> : <Trash2 size={16} />}</button>
                                    </div>
                                </div>
                                {openId === p._id && <Resources product={p} onChanged={upsert} />}
                            </article>
                        ))}
                    </div>
                )}
            {editing && <ProductForm product={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={(p) => { upsert(p); setEditing(null); }} />}
        </div>
    );
}
