/* eslint-disable react-refresh/only-export-components */
/**
 * @description Who is using Career Path.
 *
 * The standalone FuturePath owned its own session: it signed the student in,
 * kept a `token` in localStorage and fetched /auth/profile. Inside YATICORPX3 the
 * student is already signed in before this section is ever reachable, so this
 * provider is an adapter — it takes YATICORPX3 session and re-exposes it under the
 * shape every ported page expects (`{ user, loading }`, with `user.name`,
 * `user.email`, `user.xp`, `user.level`).
 *
 * It refetches rather than reusing the cached `studentData` blob because XP and
 * level are written by the server every time a task is completed, and the level
 * ring and rewards page are wrong the moment they go stale. It reads once when
 * the section mounts (and when the signed-in student changes), again whenever
 * anything in the app announces 'yati:progress-changed', and when CareerShell
 * sees a Career Path write finish between tab changes. It used to be refreshed
 * on every tab as well, which with this provider's own read made two
 * /user/profile calls per tab switch.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import lmsApi from '../../utils/api';
import { AuthContext as LmsAuthContext } from '../../context/AuthContext';

export const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const { user: lmsUser, loading: lmsLoading, isCreditSystemEnabled } = useContext(LmsAuthContext);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  // The XP and level last seen, to tell a real change from a routine re-read.
  const seen = useRef(null);
  // The YATICORPX3 session, read through a ref so `refresh` keeps one identity: the
  // YATICORPX3 re-reads its user on every 'yati:progress-changed', and a refresh
  // rebuilt on each new user object re-ran the mount read below every time.
  const lmsUserRef = useRef(lmsUser);
  useEffect(() => {
    lmsUserRef.current = lmsUser;
  });
  const lmsUserId = lmsUser?._id || lmsUser?.id || null;

  const refresh = useCallback(async () => {
    const lmsUser = lmsUserRef.current;
    if (!lmsUser) {
      setUser(null);
      setLoading(false);
      return null;
    }
    try {
      const { data } = await lmsApi.get('/user/profile', { params: { career: 1 } });
      const whole = data?.user ?? data;
      // Career Path shows only its own XP and level (2026-12-18, the user: "only Career Path's XP should show, not
      // from other features"); the student's total stays as totalXp / totalLevel.
      const fresh = whole && whole.careerXp != null
        ? { ...whole, totalXp: whole.xp, totalLevel: whole.level, xp: whole.careerXp, level: whole.careerLevel }
        : whole;
      setUser(fresh);

      // Measured against the last read — or, on the first, against the
      // session the rest of the app started from (the student's total, which is what the rest of the app shows).
      const before =
        seen.current?.id === whole?._id ? seen.current : { xp: lmsUser.xp, level: lmsUser.level };
      seen.current = { id: whole?._id, xp: whole?.xp, level: whole?.level };
      const moved = before.xp !== whole?.xp || before.level !== whole?.level;

      // Tell the rest of the app. The sidebar card and the header pills live
      // in StudentLayout, outside this provider, and only refetched on
      // navigation — so finishing a task that crossed a level left the nav
      // chip reading "Level 3" while the sidebar beside it still said "Level
      // 2 · 295 XP". A plain DOM event rather than lifted state: nothing else
      // about these two trees needs to know about each other.
      //
      // Only when something moved, though. This runs on every navigation in
      // the section, and the event also empties the Career Path read cache
      // (services/api.js), so firing it each time wiped the cache on every
      // tab change and it never served a read.
      // Marked as this provider's own, so its listener below does not answer
      // its own announcement with another read.
      if (moved) window.dispatchEvent(new CustomEvent('yati:progress-changed', { detail: { source: 'career-auth' } }));
      // Handed back as well as stored. A caller that has just completed
      // something needs the new XP total in the same tick to work out what the
      // server actually awarded, and `setUser` will not have landed by then.
      return fresh;
    } catch (error) {
      // A failed refresh must not empty the page. The cached session still has
      // the name and id everything else is keyed on; only XP may be stale.
      console.error('Could not refresh the student for Career Path:', error);
      setUser((current) => current ?? lmsUser);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!lmsLoading) refresh();
  }, [lmsLoading, lmsUserId, refresh]);

  // Anything elsewhere that moved XP (a Global Quiz win, a wallet charge, an
  // interview) announces it; the level chip and the rewards page follow.
  useEffect(() => {
    const onProgress = (event) => {
      if (event?.detail?.source !== 'career-auth') refresh();
    };
    window.addEventListener('yati:progress-changed', onProgress);
    return () => window.removeEventListener('yati:progress-changed', onProgress);
  }, [refresh]);

  return (
    <AuthContext.Provider
      value={{ user, loading: loading || lmsLoading, refresh, isCreditSystemEnabled }}
    >
      {children}
    </AuthContext.Provider>
  );
};
