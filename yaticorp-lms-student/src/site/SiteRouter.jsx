/**
 * @description The router of the combined website (the `site` build; see utils/home.js).
 *
 * BrowserRouter with one difference: the app's `/` (the Dashboard) is /dashboard in the address bar, because `/`
 * itself is the Yaticorp X3 website there. The app never sees it: locations arrive as `/`, and every link and
 * navigate('/') leaves as /dashboard, so a reload or a bookmarked link opens the Dashboard and not the website.
 */
import React from 'react';
import { Router, createPath, parsePath } from 'react-router-dom';
import { HOME_URL } from '../utils/home';

const toAddress = (to) => {
  const path = typeof to === 'string' ? parsePath(to) : to;
  return createPath({ ...path, pathname: path.pathname === '/' ? HOME_URL : path.pathname || '/' });
};

const newKey = () => Math.random().toString(36).slice(2, 10);

const read = (action = 'POP') => {
  const { pathname, search, hash } = window.location;
  const saved = window.history.state || {};
  return {
    action,
    location: { pathname: pathname === HOME_URL ? '/' : pathname, search, hash, state: saved.usr ?? null, key: saved.key || 'default' },
  };
};

export default function SiteRouter({ children, future }) {
  const [state, setStateNow] = React.useState(() => read());
  const setState = React.useCallback((next) => {
    if (future?.v7_startTransition) React.startTransition(() => setStateNow(next));
    else setStateNow(next);
  }, [future]);

  React.useLayoutEffect(() => {
    const onPop = () => setState(read('POP'));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [setState]);

  const navigator = React.useMemo(() => {
    const write = (method, action) => (to, usr) => {
      const address = toAddress(to);
      try {
        window.history[method]({ usr, key: newKey() }, '', address);
      } catch {
        // State the browser cannot keep (too large, or not cloneable): a full load of the page instead.
        window.location[method === 'pushState' ? 'assign' : 'replace'](address);
        return;
      }
      setState(read(action));
    };
    return {
      createHref: toAddress,
      go: (delta) => window.history.go(delta),
      push: write('pushState', 'PUSH'),
      replace: write('replaceState', 'REPLACE'),
    };
  }, [setState]);

  return (
    <Router location={state.location} navigationType={state.action} navigator={navigator} future={future}>
      {children}
    </Router>
  );
}
