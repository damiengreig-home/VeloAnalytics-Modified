import { useCallback, useEffect, useState } from 'react';
import { navigationSearch, resolveNavigation } from '../lib/navigation';
import type { AppPage } from '../lib/navigation';

export function usePageNavigation() {
  const [navigation, setNavigation] = useState(() => resolveNavigation(window.location.search));
  useEffect(() => {
    const restore = () => setNavigation(resolveNavigation(window.location.search));
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, []);

  const navigate = useCallback((page: AppPage) => {
    const search = navigationSearch(window.location.search, page);
    if (search !== window.location.search) {
      window.history.pushState(null, '', window.location.pathname + search + window.location.hash);
    }
    setNavigation({ page, openPmc: false });
  }, []);

  return { navigation, navigate };
}
