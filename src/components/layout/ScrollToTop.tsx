import { useEffect } from "react";
import { useLocation } from "react-router-dom";

/** Resets scroll on route changes, but not on query-string-only changes. */
export function ScrollToTop(): null {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return null;
}
