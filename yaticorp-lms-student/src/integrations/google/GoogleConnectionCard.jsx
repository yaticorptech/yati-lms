import { useEffect, useState, useSyncExternalStore } from 'react';
import { CalendarDays, Check, ChevronDown, FolderOpen, Link2, Loader2, ShieldCheck, Unlink } from 'lucide-react';
import { beginConnect, disconnect } from './api';
import { getSnapshot, refresh, subscribe } from './googleStore';
import { openExternal } from '../../native/saveFile';
import { isNative } from '../../native/platform';
import { LegalLink } from '../../pages/legal/LegalPopup';

/**
 * Connect, disconnect, and sync, in Career Path settings.
 *
 * Renders nothing at all when the server has no Google credentials, rather
 * than showing a button that cannot work. The permissions are listed here as
 * well as in the consent screen, so a student can read what they agreed to
 * long after they agreed to it.
 */
/** What Google's redirect told us, and what to say about it. */
const landing = () =>
  typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('google') || '';

const RETURNED = {
  connected: 'Connected. Your documents and your exam dates can now go to your own account.',
  denied: 'No changes made. You can connect whenever you like.',
  expired: 'That took a little too long. Please try connecting again.',
  failed: "Google couldn't finish connecting. Please try again."
};

/**
 * @param {boolean} [compact] My Profile's version: half the width beside the
 *   AI key card, so the connected account, where things go and Disconnect are
 *   packed into two lines instead of five. The Calendar keeps the full card.
 */
export default function GoogleConnectionCard({ compact = false }) {
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const [busy, setBusy] = useState('');
  // Read straight from the URL at first render rather than set in an effect:
  // the outcome of the redirect is known before anything is painted.
  const [note, setNote] = useState(() => RETURNED[landing()] || '');

  useEffect(() => {
    refresh();
  }, []);

  // Coming back from Google's consent screen: reload the status and tidy the
  // query string away so a refresh does not repeat the message.
  useEffect(() => {
    const result = landing();
    if (!result) return;
    if (result === 'connected') refresh(true);
    window.history.replaceState({}, '', window.location.pathname);
  }, []);

  if (!state.loaded || !state.available) return null;

  const connect = async () => {
    setBusy('connect');
    try {
      const { url } = await beginConnect();
      // Google refuses to sign in inside an app's web view, so the app sends
      // the student to the system browser; the connection is saved on the
      // server, and this card refreshes when they come back.
      if (isNative()) {
        await openExternal(url);
        setBusy('');
        return;
      }
      window.location.href = url;
    } catch {
      setNote('Could not reach Google. Please try again.');
      setBusy('');
    }
  };

  const unlink = async () => {
    setBusy('disconnect');
    try {
      await disconnect();
      await refresh(true);
      // The two are treated differently on purpose, so say which is which:
      // Drive holds their originals, the calendar held only copies of dates
      // they still have here.
      setNote(
        'Disconnected. Your files stay in your Drive — they are yours. The calendar we made has ' +
          'been removed; your exam dates are still here.'
      );
    } catch {
      setNote('Could not disconnect. Please try again.');
    }
    setBusy('');
  };

  return (
    <section className="rounded-2xl border border-line-200 bg-surface p-5 shadow-card">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
          <ShieldCheck className="h-5 w-5" />
        </span>
        {/* On a phone the badge sits under the title, inside the text column:
            beside it, it squeezed the description into a narrow strip of
            one or two words a line. From sm up it goes back to the corner. */}
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-black text-ink-900">Your Google account</h2>
          {state.connected && (
            <span className="mt-1 inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-0.5 text-[0.68rem] font-black text-emerald-700 sm:hidden">
              <Check className="h-3 w-3" />
              Connected
            </span>
          )}
          <p className="mt-0.5 text-xs text-ink-500">
            Keep your certificates, resume and learning bio in your own Google Drive, and your exam
            dates in your own Google Calendar.
          </p>
        </div>
        {state.connected && (
          <span className="hidden shrink-0 items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[0.68rem] font-black text-emerald-700 sm:inline-flex">
            <Check className="h-3 w-3" />
            Connected
          </span>
        )}
      </div>

      {state.connected && compact && state.calendarConnected ? (
        // On a phone the button drops under the account rather than squeezing
        // it, and the address wraps instead of being cut off — the student
        // should be able to read which account it is.
        <div className="mt-3 flex flex-col gap-2.5 rounded-xl bg-surface-50 px-3 py-2.5 sm:flex-row sm:items-center sm:gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-ink-600 sm:truncate" title={state.email || ''}>
              Linked to <span className="break-all font-mono text-ink-900">{state.email || 'your Google account'}</span>
            </p>
            <p className="mt-0.5 flex items-start gap-1.5 text-[0.7rem] text-ink-500">
              <FolderOpen className="mt-0.5 h-3 w-3 shrink-0" />
              <span className="min-w-0 sm:truncate">
                {state.folderName === state.calendarName
                  ? `Files and exam dates go to “${state.folderName}”`
                  : `Files go to “${state.folderName}” · exam dates to “${state.calendarName}”`}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={unlink}
            disabled={!!busy}
            className="fp-press inline-flex shrink-0 items-center justify-center gap-1.5 self-start rounded-lg bg-white px-3 py-2 text-[0.7rem] font-black text-ink-600 ring-1 ring-line-200 hover:text-rose-600 disabled:opacity-60 sm:py-1.5"
          >
            {busy === 'disconnect' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Unlink className="h-3 w-3" />}
            Disconnect
          </button>
        </div>
      ) : state.connected ? (
        <>
          <p className="mt-3 text-xs font-semibold text-ink-600">
            Linked to <span className="font-mono text-ink-900">{state.email || 'your Google account'}</span>
          </p>
          <dl className="mt-2 space-y-1 text-[0.7rem] text-ink-500">
            <div className="flex items-center gap-1.5">
              <FolderOpen className="h-3 w-3" /> Files go to “{state.folderName}”
            </div>
            {state.calendarConnected && (
              <div className="flex items-center gap-1.5">
                <CalendarDays className="h-3 w-3" /> Exam dates go to the “{state.calendarName}” calendar
              </div>
            )}
          </dl>

          {/* The grant covers Drive but not Calendar — either they linked
              before calendar sync existed, or they left that box unticked on
              the consent screen. Either way, saying so beats a date that
              silently never arrives. */}
          {!state.calendarConnected && (
            <div className="mt-3 rounded-lg bg-amber-50 px-3 py-2.5">
              <p className="text-[0.7rem] font-semibold text-amber-900">
                Your exam dates are not going to Google Calendar yet — this account was linked
                without calendar access. Connect again to add it.
              </p>
              <button
                type="button"
                onClick={connect}
                disabled={!!busy}
                className="fp-press mt-2 inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-2.5 py-1.5 text-[0.68rem] font-black text-white disabled:opacity-60"
              >
                {busy === 'connect' ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <CalendarDays className="h-3 w-3" />
                )}
                Add calendar access
              </button>
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={unlink}
              disabled={!!busy}
              className="fp-press inline-flex items-center gap-1.5 rounded-xl bg-surface-100 px-3 py-2 text-xs font-black text-ink-600 disabled:opacity-60"
            >
              <Unlink className="h-3.5 w-3.5" />
              Disconnect
            </button>
          </div>
        </>
      ) : (
        <>
          {/* The same words as the consent screen, so the promise made before
              connecting is still readable after it — but folded away, because
              three paragraphs of permissions opened above the button pushed
              the button itself off a phone screen, and a wall of text is not
              read more carefully than a line of it.

              Folded, never dropped: this is the page where someone decides
              whether to hand over access, so what they are handing over stays
              on it, one click away, above the button. The summary says what is
              inside rather than "Details", so the choice to open it is an
              informed one. */}
          <details className="group mt-3 rounded-xl border border-line-200 bg-surface-50">
            <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 text-[0.72rem] font-bold text-ink-700 [&::-webkit-details-marker]:hidden">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-blue-600" />
              <span className="flex-1">What connecting gives us access to</span>
              <ChevronDown
                aria-hidden
                className="h-3.5 w-3.5 shrink-0 text-ink-400 transition-transform duration-200 group-open:rotate-180"
              />
            </summary>
            <ul className="space-y-2 px-3 pt-1 pb-3">
              {(state.permissions || []).map((p) => (
                <li key={p.key} className="text-[0.72rem] leading-relaxed text-ink-600">
                  <span className="font-bold text-ink-900">{p.title}.</span> {p.why}{' '}
                  <span className="font-semibold text-emerald-700">{p.limit}</span>
                </li>
              ))}
            </ul>
          </details>
          {/* Where a student decides whether to hand over access is exactly
              where the promises about it should be one click away. */}
          <p className="mt-3 text-[0.68rem] text-ink-500">
            Read our{' '}
            <LegalLink doc="privacy" className="font-bold text-blue-600 hover:underline">
              Privacy Policy
            </LegalLink>{' '}
            and{' '}
            <LegalLink doc="terms" className="font-bold text-blue-600 hover:underline">
              Terms of Service
            </LegalLink>
            .
          </p>
          <button
            type="button"
            onClick={connect}
            disabled={!!busy}
            className="fp-press mt-4 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-black text-white disabled:opacity-60"
          >
            {busy === 'connect' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
            Connect Google
          </button>
        </>
      )}

      {state.needsReconnect && (
        <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[0.7rem] font-semibold text-amber-800">
          Google has stopped accepting our access, usually because it was removed from your account
          settings. Connect again to resume saving.
        </p>
      )}
      {note && <p className="mt-3 text-[0.7rem] font-semibold text-ink-600">{note}</p>}
    </section>
  );
}
