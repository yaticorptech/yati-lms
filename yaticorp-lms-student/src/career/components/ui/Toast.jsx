import { createContext, useContext, useCallback, useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import useBackClose from '../../../native/useBackClose';
import { createPortal } from 'react-dom';
import { CheckCircle2, AlertCircle, Info, X, Map, Target, WifiOff, Hourglass } from 'lucide-react';

const ToastContext = createContext(null);

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
};

const VARIANTS = {
  success: { icon: CheckCircle2, ring: 'ring-emerald-200', iconClass: 'text-emerald-600', bar: 'bg-emerald-500' },
  error:   { icon: AlertCircle,  ring: 'ring-red-200',     iconClass: 'text-red-600',     bar: 'bg-red-500' },
  info:    { icon: Info,         ring: 'ring-brand-200',   iconClass: 'text-link',   bar: 'bg-brand-500' }
};

function Toast({ toast, onDismiss }) {
  const { icon: Icon, ring, iconClass, bar } = VARIANTS[toast.variant] || VARIANTS.info;
  const [leaving, setLeaving] = useState(false);

  const dismiss = useCallback(() => {
    setLeaving(true);
    setTimeout(() => onDismiss(toast.id), 200);
  }, [onDismiss, toast.id]);

  useEffect(() => {
    if (toast.duration === 0) return;
    const timer = setTimeout(dismiss, toast.duration);
    return () => clearTimeout(timer);
  }, [dismiss, toast.duration]);

  return (
    <div
      role="status"
      aria-live="polite"
      className={`pointer-events-auto w-full overflow-hidden rounded-xl bg-surface shadow-float ring-1 ${ring} transition-all duration-200 ${
        leaving ? 'translate-x-6 opacity-0' : 'animate-slide-in'
      }`}
    >
      <div className="flex items-start gap-3 p-4">
        <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${iconClass}`} />
        <div className="min-w-0 flex-1">
          {toast.title && <p className="text-sm font-semibold text-ink-900">{toast.title}</p>}
          {/* AI/quota errors can be long, so let them wrap and scroll rather than clip. */}
          <p className="max-h-40 overflow-y-auto text-sm leading-relaxed break-words text-ink-600">
            {toast.message}
          </p>
        </div>
        <button
          onClick={dismiss}
          aria-label="Dismiss notification"
          className="-my-2 -mr-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-ink-400 transition-colors hover:bg-surface-100 hover:text-ink-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className={`h-0.5 w-full ${bar} opacity-70`} />
    </div>
  );
}

/*
 * Errors are a popup, not a "Something went wrong" toast (2026-12-19, the user: "everywhere, don't give Something went
 * wrong, give a proper popup"). One popup at a time, the same message twice shows once. A message that means a step is
 * missing (no goal, no roadmap) gets its own heading and a button to that step; being offline gets its own heading.
 */
function explain(message = '', title) {
  const m = String(message);
  if (/roadmap and goal must exist|build your roadmap|no roadmap found/i.test(m)) {
    return { title: 'Build your roadmap first', icon: Map, text: 'This needs your roadmap. Build it first, then come back here.', to: '/career/roadmap', action: 'Build my roadmap' };
  }
  if (/no career goal|set up your career path goal|create a goal first|add a career goal before/i.test(m)) {
    return { title: 'Set your goal first', icon: Target, text: 'Answer a few questions about your goal first, then come back here.', to: '/career/onboarding', action: 'Start onboarding' };
  }
  if (/still being built/i.test(m)) {
    return { title: 'Almost ready', icon: Hourglass, text: m };
  }
  if (/offline|network error|failed to fetch/i.test(m)) {
    return { title: "You're offline", icon: WifiOff, text: 'Check your internet connection and try again.' };
  }
  return { title: title || "That didn't work", icon: AlertCircle, text: m || 'Please try again in a moment.' };
}

function ErrorPopup({ item, onClose }) {
  const e = explain(item.message, item.title);
  const Icon = e.icon;
  const okRef = useRef(null);
  useBackClose(onClose);
  useEffect(() => {
    okRef.current?.focus();
    const esc = (ev) => { if (ev.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [onClose]);
  return createPortal(
    <div data-loop-avoid className="fixed inset-0 z-[140] flex items-end justify-center bg-slate-900/50 p-4 backdrop-blur-sm sm:items-center" onClick={onClose}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={`err-${item.id}-t`}
        aria-describedby={`err-${item.id}-d`}
        className="animate-scale-in w-full max-w-sm overflow-hidden rounded-3xl bg-surface shadow-2xl"
        onClick={(ev) => ev.stopPropagation()}
      >
        <div className="relative bg-gradient-to-br from-brand-700 via-indigo-600 to-fuchsia-600 px-6 pt-6 pb-5 text-white">
          <button type="button" onClick={onClose} aria-label="Close" className="absolute top-3 right-3 rounded-full p-1.5 text-white/80 hover:bg-white/15">
            <X className="h-4 w-4" />
          </button>
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
            <Icon className="h-6 w-6" />
          </span>
          <h2 id={`err-${item.id}-t`} className="mt-4 pr-6 text-xl leading-tight font-black">{e.title}</h2>
        </div>
        <div className="px-6 py-5">
          {/* AI/quota messages can be long: they wrap and scroll. */}
          <p id={`err-${item.id}-d`} className="max-h-48 overflow-y-auto text-sm leading-relaxed break-words text-ink-600">{e.text}</p>
          <div className="mt-5 flex flex-col gap-2.5">
            {e.to ? (
              <>
                <Link
                  to={e.to}
                  onClick={onClose}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-brand-600 via-indigo-600 to-fuchsia-600 px-5 py-3 text-sm font-black text-white shadow-[0_12px_28px_-10px_rgba(99,57,233,0.75)]"
                >
                  <Icon className="h-4 w-4" />
                  {e.action}
                </Link>
                <button ref={okRef} type="button" onClick={onClose} className="w-full rounded-2xl px-5 py-2.5 text-sm font-bold text-ink-500 hover:bg-surface-100">
                  Not now
                </button>
              </>
            ) : (
              <button
                ref={okRef}
                type="button"
                onClick={onClose}
                className="w-full rounded-2xl bg-gradient-to-r from-brand-600 via-indigo-600 to-fuchsia-600 px-5 py-3 text-sm font-black text-white shadow-[0_12px_28px_-10px_rgba(99,57,233,0.75)]"
              >
                OK
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

export function ToastProvider({ children }) {
  // Error popups waiting their turn; the first one shows.
  const [errors, setErrors] = useState([]);
  const closeError = useCallback(() => setErrors((prev) => prev.slice(1)), []);
  const pushError = useCallback((message, title) => {
    setErrors((prev) => {
      const key = `${title || ''}|${message || ''}`;
      if (prev.some((x) => x.key === key)) return prev;
      return [...prev, { key, message, title, id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}` }];
    });
  }, []);

  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback((message, { title, variant = 'info', duration = 6000 } = {}) => {
    // Errors stay longer - they usually carry an instruction to act on.
    const resolved = duration ?? (variant === 'error' ? 9000 : 6000);
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, title, variant, duration: resolved }]);
    return id;
  }, []);

  const toast = {
    success: (message, title = 'Success') => push(message, { title, variant: 'success' }),
    // A popup, not a toast. The old default heading "Something went wrong" is gone: no title → "That didn't work".
    error: (message, title) => pushError(message, title === 'Something went wrong' ? undefined : title),
    info: (message, title) => push(message, { title, variant: 'info' })
  };

  return (
    <ToastContext.Provider value={toast}>
      {children}
      {errors[0] && <ErrorPopup key={errors[0].id} item={errors[0]} onClose={closeError} />}
      {/* data-loop-avoid: Yati, the mascot, keeps off the toasts and stops talking over them (loop-walker.js, AVOID).
          On <body>, and just under the app's top bar (the Global Quiz notice's place). This provider sits inside
          the page, whose layer is under the top bar, so the toasts were drawn behind it with their first line
          hidden; and at the very top they covered the wallet and the profile. Above the Global Quiz notice
          (z-120, the same corner): a toast answers what the student just did, and lasts seconds. */}
      {createPortal(
        <div data-loop-avoid className="pointer-events-none fixed right-3 top-[4.75rem] z-[130] flex w-[min(24rem,calc(100vw-1.5rem))] flex-col gap-3 sidebar:right-6 sidebar:top-20">
          {toasts.map((t) => (
            <Toast key={t.id} toast={t} onDismiss={dismiss} />
          ))}
        </div>,
        document.body
      )}
    </ToastContext.Provider>
  );
}
