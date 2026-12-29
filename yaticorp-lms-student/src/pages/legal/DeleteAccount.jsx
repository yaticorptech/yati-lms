/**
 * Delete my account, at /delete-account.
 *
 * Google Play and the App Store require that anyone who can sign up in the app
 * can delete the account from inside it, and Play also wants a web address for
 * it: this one page is both. Signed in, it asks for the password and deletes;
 * signed out, it says how, and links to sign in.
 *
 * Influencers (creators) delete theirs at /influencer/delete-account
 * (influencer/InfluencerDeleteAccount.jsx): one signed in here is sent there, and
 * signed out this page says how, so the one web address covers both.
 */
import { useContext, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { AlertTriangle, Trash2, CheckCircle2 } from 'lucide-react';
import { AuthContext } from '../../context/AuthContext';
import { forgetStudent } from '../../utils/sessionExpiry';
import api from '../../utils/api';
import { COMPANY } from './company';
import { deleteAfterSignIn, hasInfluencerSession } from '../../influencer/influencerSession';

export default function DeleteAccount() {
  const { user } = useContext(AuthContext);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const ready = password && confirm.trim().toUpperCase() === 'DELETE' && !busy;

  // An influencer is signed in on this device, not a student: their own delete page.
  if (!user && !done && hasInfluencerSession()) return <Navigate to="/influencer/delete-account" replace />;

  const submit = async (e) => {
    e.preventDefault();
    if (!ready) return;
    setBusy(true); setError('');
    try {
      await api.delete('/user/me', { data: { password } });
      forgetStudent();
      setDone(true);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not delete your account. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-10">
      <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900">
          <Trash2 size={22} className="text-rose-600" /> Delete your YATICORPX3 account
        </h1>

        {done ? (
          <div className="mt-6 space-y-4">
            <p className="flex items-start gap-2 text-slate-700">
              <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-emerald-600" />
              Your account and its data have been deleted. Thank you for learning with us.
            </p>
            <button type="button" onClick={() => window.location.assign('/login')} className="w-full rounded-xl bg-slate-900 py-3 font-semibold text-white">
              Done
            </button>
          </div>
        ) : (
          <>
            <div className="mt-4 space-y-2 text-sm text-slate-600">
              <p>Deleting your account removes, permanently:</p>
              <ul className="list-disc space-y-1 pl-5">
                <li>your profile: name, email, phone number and photo</li>
                <li>your courses, progress, quiz scores, certificates and Learning Bio</li>
                <li>your games, XP, badges, streaks, Career Path plans and community posts</li>
              </ul>
              <p>Payment and wallet records are kept as the law requires, no longer linked to you. Your activation card becomes unused again.</p>
            </div>

            {user ? (
              <form onSubmit={submit} className="mt-6 space-y-4">
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                  <AlertTriangle size={18} className="mt-0.5 shrink-0" />
                  This cannot be undone. Signed in as <strong className="ml-1">{user.name}</strong>.
                </div>
                <label className="block text-sm font-medium text-slate-700">
                  Your password
                  <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base outline-none focus:border-rose-500" />
                </label>
                <label className="block text-sm font-medium text-slate-700">
                  Type <strong>DELETE</strong> to confirm
                  <input type="text" autoCapitalize="characters" value={confirm} onChange={(e) => setConfirm(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base outline-none focus:border-rose-500" />
                </label>
                {error && <p className="text-sm font-medium text-rose-600">{error}</p>}
                <button type="submit" disabled={!ready}
                  className="w-full rounded-xl bg-rose-600 py-3 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40">
                  {busy ? 'Deleting…' : 'Delete my account'}
                </button>
                <Link to="/" className="block text-center text-sm font-medium text-slate-500 hover:text-slate-700">Cancel</Link>
              </form>
            ) : (
              <div className="mt-6 space-y-3 text-sm text-slate-600">
                <p><strong>In the app or on this website:</strong> sign in, then open the menu and tap <strong>Delete my account</strong>, or come back to this page.</p>
                <Link to="/login" className="block w-full rounded-xl bg-slate-900 py-3 text-center font-semibold text-white">Sign in to delete</Link>
                <p><strong>Creator (influencer) account?</strong> <Link to="/influencer/login" onClick={deleteAfterSignIn} className="font-semibold text-indigo-600 hover:underline">Sign in as a creator</Link> and the delete page opens next. It is also in the creator studio, under <strong>Delete my account</strong>.</p>
                <p>Can&apos;t sign in? Write to <a className="font-semibold text-indigo-600" href={`mailto:${COMPANY.privacyEmail}?subject=Delete%20my%20account`}>{COMPANY.privacyEmail}</a> from your registered email with your card or phone number, and we will delete it within 7 days.</p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
