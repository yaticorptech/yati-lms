/**
 * Choose a profile picture: upload a photo (cropped round), or pick one of
 * the ready-made avatars. A profile picture is compulsory, so there is no
 * way back to a blank circle here — only to another picture.
 *
 * `required`: the student has no picture yet (see ProfilePictureGate). The
 * popup then cannot be closed — no ×, no Cancel, no click outside — until
 * a picture is saved. Its footer still offers a way out that is not a
 * picture: Sign out, or Contact support for a student whose upload will not
 * work. Otherwise it is My Profile's "Change photo".
 *
 * `account`: someone other than the signed-in student (the teacher
 * dashboard): { picture, saveAvatar(url), uploadPhoto(formData), onSaved(data),
 * remove() } in place of the student's profile calls, in the teacher side's
 * emerald. With `remove` (a teacher's photo is optional) the picker also
 * offers Remove photo.
 */
import { useCallback, useContext, useRef, useState } from 'react';
import Cropper from 'react-easy-crop';
import { Check, Loader2, LogOut, MessageCircleQuestion, Send, Sparkles, Trash2, Upload, X, ZoomIn, ZoomOut } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import api from '../utils/api';
import Portal from './Portal';
import { getCroppedBlob, UNREADABLE } from '../utils/cropImage';
import { AVATAR_COUNTS } from '../native/pictures';
import useBackClose from '../native/useBackClose';

// Ready-made avatars for students who would rather not upload a photo,
// grouped the way people look for them: boys, girls, kids, and elders.
// The tiles are flat vector illustrations in pastel circles, shipped with
// the app under public/avatars/<group>/<n>.jpg. Elders are middle-aged
// uncles and aunties rather than grandparents. The server turns the
// relative path into an absolute URL on save so the same picture also
// shows in the admin panel.
// How many of each are on offer comes from native/pictures.js, which also
// shows any saved avatar outside these as one of them.
const AVATAR_GROUPS = [
    { id: 'boys', label: 'Boys', count: AVATAR_COUNTS.boys },
    { id: 'girls', label: 'Girls', count: AVATAR_COUNTS.girls },
    { id: 'kids', label: 'Kids', count: AVATAR_COUNTS.kids },
    { id: 'elders', label: 'Elders', count: AVATAR_COUNTS.elders },
].map(g => ({ ...g, tiles: Array.from({ length: g.count }, (_, i) => `/avatars/${g.id}/${i + 1}.jpg`) }));

// The picker's accent: indigo for students, emerald for teachers.
const ACCENTS = {
    indigo: { button: 'bg-indigo-600 hover:bg-indigo-700', chip: 'bg-indigo-600 text-white', ring: 'border-indigo-600 ring-2 ring-indigo-200', dot: 'bg-indigo-600', range: 'accent-indigo-600' },
    emerald: { button: 'bg-emerald-700 hover:bg-emerald-800', chip: 'bg-emerald-700 text-white', ring: 'border-emerald-600 ring-2 ring-emerald-200', dot: 'bg-emerald-600', range: 'accent-emerald-600' }
};

/**
 * The required picker's way to ask for help: a short message to the support
 * team (the same tickets the Contact Admin forms send), signed with the
 * student's own name and email, or a phone call.
 */
const SupportMessage = ({ user }) => {
    const [message, setMessage] = useState('');
    const [state, setState] = useState('idle');     // idle | sending | sent | failed
    const send = async (e) => {
        e.preventDefault();
        if (!message.trim()) return;
        setState('sending');
        try {
            await api.post('/tickets', {
                name: user?.name || 'Student', email: user?.email || '', cardNumber: user?.cardNumber || '',
                subject: 'Help adding a profile picture', message: message.trim(), page: 'dashboard'
            });
            setState('sent');
        } catch {
            setState('failed');
        }
    };
    if (state === 'sent') {
        return <p role="status" className="rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700">Sent. We will get back to you at {user?.email || 'your email'}.</p>;
    }
    return (
        <form onSubmit={send} className="space-y-2 text-left">
            <label htmlFor="picker-support-message" className="block text-xs font-semibold text-slate-600">
                What is going wrong? Or call us on <a href="tel:9535440195" className="font-bold text-indigo-600 hover:underline">9535440195</a>.
            </label>
            <textarea id="picker-support-message" rows={2} value={message} onChange={(e) => setMessage(e.target.value)}
                className="w-full resize-none rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                placeholder="For example: my photo will not upload" />
            {state === 'failed' && <p role="alert" className="text-xs font-semibold text-red-600">That did not send. Please try again, or call us.</p>}
            <button type="submit" disabled={!message.trim() || state === 'sending'}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-900 disabled:opacity-50">
                {state === 'sending' ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />} Send to support
            </button>
        </form>
    );
};

export default function PhotoPicker({ required = false, onClose, account = null, uniform: uniformProp }) {
    const { user, setUser, logout } = useContext(AuthContext);
    // A student in an institution uploads their real photo in uniform — no avatars (2026-11-16).
    // Not asked of a demo (presentation) card (2026-11-19): it may keep an avatar.
    const uniform = uniformProp ?? (!account && !!user?.organizationId && !user?.demoCard);
    const accent = ACCENTS[account ? 'emerald' : 'indigo'];
    const currentPicture = account ? account.picture : user?.profilePicture;
    const [helpOpen, setHelpOpen] = useState(false);
    const photoInputRef = useRef(null);
    const [avatarGroup, setAvatarGroup] = useState(AVATAR_GROUPS[0].id);
    const [selectedAvatar, setSelectedAvatar] = useState(null);
    // Avatar pictures that failed to load, so their tiles drop out instead of
    // showing a broken image.
    const [brokenAvatars, setBrokenAvatars] = useState([]);
    const [savingAvatar, setSavingAvatar] = useState(false);

    // Crop step, after a photo is chosen
    const [cropSrc, setCropSrc] = useState(null);       // raw data URL of selected image
    const [crop, setCrop] = useState({ x: 0, y: 0 });
    const [zoom, setZoom] = useState(1);
    const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);
    const [uploading, setUploading] = useState(false);
    // What went wrong, said inside the popup. These were browser alert()
    // boxes, which a phone shows as a bare system prompt over the app.
    const [problem, setProblem] = useState('');
    const onCropComplete = useCallback((_, pixels) => setCroppedAreaPixels(pixels), []);

    const close = () => { if (!required && !savingAvatar && !uploading) onClose?.(); };
    // Android's back button: the crop step goes back to the choices (it opened last, so it is on top), else the picker closes.
    useBackClose(close);
    useBackClose(() => { if (!uploading) { setCropSrc(null); setProblem(''); } }, Boolean(cropSrc));

    // The server's own words when it sent some. A 5xx used to be replaced
    // wholesale, which dropped "…or pick an avatar" from a failed photo save;
    // only a bare "Server error" is still put in plainer terms.
    const said = (err) => {
        const message = err.response?.data?.message;
        return message && !/^server error$/i.test(message) ? message : '';
    };

    const keep = (changes) => {
        const updated = { ...user, ...changes };
        setUser(updated);
        localStorage.setItem('studentData', JSON.stringify(updated));
    };

    // A chosen avatar goes straight to the profile: no upload involved.
    const savePictureUrl = async (profilePicture) => {
        setSavingAvatar(true);
        setProblem('');
        try {
            if (account) account.onSaved(await account.saveAvatar(profilePicture));
            else keep((await api.put('/user/profile', { profilePicture })).data);
            onClose?.();
        } catch (err) {
            setProblem(said(err) || (err.response ? 'Failed to update photo. Please try again.' : 'You appear to be offline. Please try again.'));
        } finally {
            setSavingAvatar(false);
        }
    };

    // A teacher's photo is optional: back to their initials.
    const removePhoto = async () => {
        setSavingAvatar(true);
        setProblem('');
        try {
            account.onSaved(await account.remove());
            onClose?.();
        } catch (err) {
            setProblem(said(err) || (err.response ? 'The photo could not be removed. Please try again.' : 'You appear to be offline. Please try again.'));
        } finally {
            setSavingAvatar(false);
        }
    };

    // Step 1: a photo is chosen → the crop step
    const handlePhotoSelect = (e) => {
        const file = e.target.files?.[0];
        // Cleared first, so picking the same file again after a refusal still
        // fires a change.
        e.target.value = '';
        if (!file) return;
        if (!file.type.startsWith('image/')) { setProblem('Please choose an image file (JPG, PNG or WebP).'); return; }
        if (file.size > 10 * 1024 * 1024) { setProblem('That image is over 10 MB. Please choose a smaller one.'); return; }
        setProblem('');
        const reader = new FileReader();
        reader.onload = () => { setCropSrc(reader.result); setCrop({ x: 0, y: 0 }); setZoom(1); };
        reader.onerror = () => setProblem(UNREADABLE);
        reader.readAsDataURL(file);
    };

    // Step 2: the crop is confirmed → the cropped photo goes to the server
    // (Cloudinary), which saves it on the profile.
    const handleCropConfirm = async () => {
        if (!croppedAreaPixels || !cropSrc) return;
        setUploading(true);
        setProblem('');
        try {
            const blob = await getCroppedBlob(cropSrc, croppedAreaPixels);
            const fd = new FormData();
            fd.append('profilePicture', blob, 'profile.jpg');
            if (account) account.onSaved(await account.uploadPhoto(fd));
            else {
                const res = await api.post('/user/profile/picture', fd, {
                    headers: { 'Content-Type': 'multipart/form-data' },
                });
                keep({ profilePicture: res.data.profilePicture });
            }
            setCropSrc(null);
            onClose?.();
        } catch (err) {
            // The server says why; with no answer at all, the connection is the problem.
            setProblem(said(err)
                || (err.message === UNREADABLE ? UNREADABLE
                    : err.response ? 'Failed to upload photo. Please try again.' : 'You appear to be offline. Please try again.'));
        } finally {
            setUploading(false);
        }
    };

    const group = AVATAR_GROUPS.find(g => g.id === avatarGroup) || AVATAR_GROUPS[0];

    return (
        <Portal>
            <input ref={photoInputRef} type="file" accept="image/*" className="hidden" onChange={handlePhotoSelect} />

            {/* ── Photo / Avatar Picker ── */}
            {!cropSrc && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm" onClick={close}>
                    <div
                        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
                        onClick={e => e.stopPropagation()}
                        role="dialog" aria-modal="true" aria-labelledby="picker-title" data-required={required ? 'true' : undefined}
                    >
                        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
                            <div className="min-w-0">
                                <h3 id="picker-title" className="font-bold text-slate-800">{uniform ? 'Upload your photo in uniform' : required ? 'Add your profile picture' : 'Change photo'}</h3>
                                {uniform
                                    ? <p className="mt-0.5 text-sm text-slate-500">Your institution uses this photo on your ID, admit card and marks card, so it must be a real photo of you in uniform.</p>
                                    : required && <p className="mt-0.5 text-sm text-slate-500">Every student needs a profile picture. Upload your photo or pick an avatar to continue.</p>}
                            </div>
                            {!required && (
                                <button onClick={close} disabled={savingAvatar} className="text-slate-400 hover:text-slate-600" aria-label="Close"><X size={18} /></button>
                            )}
                        </div>

                        <div className="overflow-y-auto px-5 py-4">
                            <div className="flex gap-2">
                                <button
                                    onClick={() => photoInputRef.current?.click()}
                                    disabled={savingAvatar}
                                    className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold text-white transition-colors disabled:opacity-60 ${accent.button}`}
                                >
                                    <Upload size={15} /> {uniform ? 'Upload photo in uniform' : 'Upload a photo'}
                                </button>
                                {account?.remove && currentPicture && (
                                    <button type="button" onClick={removePhoto} disabled={savingAvatar}
                                        className="flex items-center justify-center gap-2 rounded-xl border border-red-200 px-4 py-2.5 text-sm font-bold text-red-600 transition-colors hover:bg-red-50 disabled:opacity-60">
                                        <Trash2 size={15} /> Remove photo
                                    </button>
                                )}
                            </div>
                            {problem && (
                                <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{problem}</p>
                            )}

                            {uniform && (
                                <div className="mt-4 rounded-xl bg-slate-50 p-4 ring-1 ring-slate-100">
                                    <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">A good uniform photo</p>
                                    <ul className="mt-2 grid gap-1.5 text-sm text-slate-700 sm:grid-cols-2">
                                        {['Wearing your institution uniform', 'Face straight to the camera', 'Plain, light background', 'Good light — no filters or sunglasses'].map((t) => (
                                            <li key={t} className="flex items-start gap-2"><Check size={15} className="mt-0.5 shrink-0 text-emerald-600" /> {t}</li>
                                        ))}
                                    </ul>
                                </div>
                            )}

                            {!uniform && (<>
                            <div className="my-4 flex items-center gap-3 text-[11px] font-black uppercase tracking-wider text-slate-400">
                                <span className="h-px flex-1 bg-slate-200" />
                                <span className="flex items-center gap-1"><Sparkles size={12} /> or pick an avatar</span>
                                <span className="h-px flex-1 bg-slate-200" />
                            </div>

                            {/* Group chips: boys, girls, kids, elders */}
                            <div className="flex flex-wrap gap-1.5">
                                {AVATAR_GROUPS.map(g => (
                                    <button
                                        key={g.id}
                                        onClick={() => { setAvatarGroup(g.id); setSelectedAvatar(null); }}
                                        className={`rounded-full px-3 py-1 text-xs font-bold transition-colors ${avatarGroup === g.id ? accent.chip : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                                    >
                                        {g.label}
                                    </button>
                                ))}
                            </div>

                            {/* Avatar grid */}
                            {group.tiles.every((u) => brokenAvatars.includes(u)) && (
                                <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
                                    The ready-made avatars are not available on this server. Upload a photo instead.
                                </p>
                            )}
                            <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-5">
                                {group.tiles.filter((u) => !brokenAvatars.includes(u)).map((url, i) => {
                                    // The saved picture may be the absolute form of this path.
                                    const active = selectedAvatar === url || (!selectedAvatar && !!currentPicture && currentPicture.endsWith(url));
                                    return (
                                        <button
                                            key={url}
                                            onClick={() => setSelectedAvatar(url)}
                                            disabled={savingAvatar}
                                            className={`relative aspect-square overflow-hidden rounded-full border-4 bg-white transition-transform hover:scale-105 ${active ? accent.ring : 'border-transparent'}`}
                                            aria-label={`Avatar ${i + 1}`}
                                            aria-pressed={active}
                                        >
                                            <img src={url} alt="" loading="lazy" className="h-full w-full object-cover"
                                                onError={() => setBrokenAvatars((b) => (b.includes(url) ? b : [...b, url]))} />
                                            {active && (
                                                <span className={`absolute bottom-0 right-0 flex h-5 w-5 items-center justify-center rounded-full text-white ${accent.dot}`}><Check size={12} /></span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                            </>)}
                        </div>

                        {(!uniform || !required) && (
                        <div className="flex gap-3 border-t border-slate-100 px-5 py-4">
                            {!required && (
                                <button
                                    onClick={close}
                                    disabled={savingAvatar}
                                    className="flex-1 rounded-xl border border-slate-200 py-2.5 text-sm font-bold text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-60"
                                >
                                    Cancel
                                </button>
                            )}
                            {!uniform && <button
                                onClick={() => selectedAvatar && savePictureUrl(selectedAvatar)}
                                disabled={!selectedAvatar || savingAvatar}
                                className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${accent.button}`}
                            >
                                {savingAvatar ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Use this avatar
                            </button>}
                        </div>
                        )}

                        {/* Required, but never a trap: the way out that is not a picture. */}
                        {required && (
                            <div className="space-y-2 border-t border-slate-100 bg-slate-50 px-5 py-3">
                                {helpOpen && <SupportMessage user={user} />}
                                <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-slate-500">
                                    <span>Can&apos;t add one right now?</span>
                                    <button type="button" onClick={() => setHelpOpen((v) => !v)} aria-expanded={helpOpen}
                                        className="inline-flex items-center gap-1 font-bold text-indigo-600 hover:underline">
                                        <MessageCircleQuestion size={13} /> Contact support
                                    </button>
                                    {logout && (
                                        <button type="button" onClick={logout}
                                            className="inline-flex items-center gap-1 font-bold text-slate-600 hover:underline">
                                            <LogOut size={13} /> Sign out
                                        </button>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* ── Crop step: Cancel goes back to the choices ── */}
            {cropSrc && (
                <div className="fixed inset-0 z-[200] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden" role="dialog" aria-modal="true" aria-label="Crop Photo">
                        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
                            <h3 className="font-bold text-slate-800">Crop Photo</h3>
                            <button onClick={() => { setCropSrc(null); setProblem(''); }} disabled={uploading} className="text-slate-400 hover:text-slate-600" aria-label="Back"><X size={18} /></button>
                        </div>

                        {/* Crop area */}
                        <div className="relative w-full bg-slate-900" style={{ height: 300 }}>
                            <Cropper
                                image={cropSrc}
                                crop={crop}
                                zoom={zoom}
                                aspect={1}
                                cropShape="round"
                                showGrid={false}
                                onCropChange={setCrop}
                                onZoomChange={setZoom}
                                onCropComplete={onCropComplete}
                            />
                        </div>

                        {/* Zoom slider */}
                        <div className="px-5 py-3 flex items-center gap-3 border-t border-slate-100">
                            <ZoomOut size={16} className="text-slate-400 flex-shrink-0" />
                            <input
                                type="range" min={1} max={3} step={0.05}
                                value={zoom}
                                onChange={e => setZoom(Number(e.target.value))}
                                className={`flex-1 ${accent.range}`}
                            />
                            <ZoomIn size={16} className="text-slate-400 flex-shrink-0" />
                        </div>

                        {problem && (
                            <p role="alert" className="mx-5 mb-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{problem}</p>
                        )}
                        <div className="flex gap-3 px-5 pb-5">
                            <button
                                onClick={() => { setCropSrc(null); setProblem(''); }}
                                disabled={uploading}
                                className="flex-1 py-2.5 border border-slate-200 text-slate-600 font-bold rounded-xl text-sm hover:bg-slate-50 transition-colors disabled:opacity-60"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleCropConfirm}
                                disabled={uploading}
                                className={`flex-1 py-2.5 text-white font-bold rounded-xl text-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-60 ${accent.button}`}
                            >
                                {uploading ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Apply & Upload
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </Portal>
    );
}
