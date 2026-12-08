import * as React from "react";

export const MOBILE_BREAKPOINT = 1024;
export const FULL_SIDEBAR_BREAKPOINT = 1280;

export const isMobileViewport = (width: number) => width < MOBILE_BREAKPOINT;
export const isCompactSidebarViewport = (width: number) => (
  width >= MOBILE_BREAKPOINT && width < FULL_SIDEBAR_BREAKPOINT
);

export function useIsMobile() {
  const [isMobile, setIsMobile] = React.useState(() => (
    typeof window === "undefined" ? false : isMobileViewport(window.innerWidth)
  ));

  React.useEffect(() => {
    const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`);
    const onChange = () => {
      setIsMobile(isMobileViewport(window.innerWidth));
    };
    mql.addEventListener("change", onChange);
    onChange();
    return () => mql.removeEventListener("change", onChange);
  }, []);

  return isMobile;
}

export function useIsCompactSidebar() {
  const [isCompact, setIsCompact] = React.useState(() => (
    typeof window === "undefined" ? false : isCompactSidebarViewport(window.innerWidth)
  ));

  React.useEffect(() => {
    const mql = window.matchMedia(`(min-width: ${MOBILE_BREAKPOINT}px) and (max-width: ${FULL_SIDEBAR_BREAKPOINT - 1}px)`);
    const onChange = () => setIsCompact(isCompactSidebarViewport(window.innerWidth));
    mql.addEventListener("change", onChange);
    onChange();
    return () => mql.removeEventListener("change", onChange);
  }, []);

  return isCompact;
}
