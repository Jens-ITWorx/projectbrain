"use client";

import React from 'react';
import { useLocation } from 'react-router-dom';
import { X } from 'lucide-react';
import Header from './Header';
import { MobileNavigation, NavigationToneReporter } from './Navigation';
import { useIsMobile } from '@/hooks/use-mobile';
import { getProjectIdFromPath } from '@/shared/lib/navigation';
import { projectSign } from '@/shared/lib/projectIdentity';
import { useExperience, type InspectorContent } from '@/shared/contexts/ExperienceContext';

interface AppLayoutProps {
  children: React.ReactNode;
}

/** From this width the inspector is a column next to the content; below it, a dialog over it. */
const INSPECTOR_COLUMN_QUERY = "(min-width: 1400px)";
const EXIT_MS = 180;

const useMediaQuery = (query: string) => {
  const [matches, setMatches] = React.useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
  React.useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);
  return matches;
};

const motionAllowed = () => document.documentElement.dataset.motion !== "off" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Inspector. On wide screens it is a column next to the content (it never floats
 * over it); on narrower screens it is a modal dialog with a focus trap. Focus moves
 * to it on open and returns to the element that opened it on close.
 */
const Inspector = () => {
  const { inspector, closeInspector } = useExperience();
  const asColumn = useMediaQuery(INSPECTOR_COLUMN_QUERY);
  const panelRef = React.useRef<HTMLElement>(null);
  const closeRef = React.useRef<HTMLButtonElement>(null);
  const openerRef = React.useRef<HTMLElement | null>(null);
  // Keep the last content during the exit animation.
  const [shown, setShown] = React.useState<InspectorContent | undefined>(inspector);
  const [leaving, setLeaving] = React.useState(false);

  React.useEffect(() => {
    if (inspector) {
      if (!shown && document.activeElement instanceof HTMLElement && !panelRef.current?.contains(document.activeElement)) openerRef.current = document.activeElement;
      setShown(inspector);
      setLeaving(false);
      return;
    }
    if (!shown) return;
    const restore = () => {
      const opener = openerRef.current;
      openerRef.current = null;
      if (opener && opener.isConnected && panelRef.current?.contains(document.activeElement)) opener.focus({ preventScroll: true });
      else if (opener && opener.isConnected && document.activeElement === document.body) opener.focus({ preventScroll: true });
    };
    if (!motionAllowed()) { restore(); setShown(undefined); return; }
    setLeaving(true);
    const timer = window.setTimeout(() => { restore(); setShown(undefined); setLeaving(false); }, EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [inspector, shown]);

  // The panel renders one pass after `inspector` changes, so focus follows `shown`.
  React.useEffect(() => { if (shown && !leaving) closeRef.current?.focus({ preventScroll: true }); }, [shown?.id, shown, leaving]);

  const trapFocus = (event: React.KeyboardEvent<HTMLElement>) => {
    if (asColumn || event.key !== "Tab" || !panelRef.current) return;
    const focusable = [...panelRef.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter((element) => element.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  };

  if (!shown) return null;
  return (
    <>
      {asColumn ? null : <div aria-hidden="true" data-leaving={leaving || undefined} className="pb-inspector-backdrop fixed inset-0 z-30 bg-background/60 backdrop-blur-[2px]" onClick={closeInspector} />}
      <aside
        ref={panelRef}
        role={asColumn ? "complementary" : "dialog"}
        aria-modal={asColumn ? undefined : true}
        aria-label={`Inspector: ${shown.title}`}
        data-leaving={leaving || undefined}
        onKeyDown={trapFocus}
        className="pb-inspector fixed inset-y-0 right-0 z-40 flex w-[min(92vw,400px)] flex-col border-l bg-card shadow-2xl min-[1400px]:static min-[1400px]:z-auto min-[1400px]:w-[380px] min-[1400px]:shrink-0 min-[1400px]:bg-card/60 min-[1400px]:shadow-none"
      >
        <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
          <div className="min-w-0">
            {shown.kicker ? <p className="pb-label">{shown.kicker}</p> : null}
            <h2 className="mt-1 truncate text-base font-medium">{shown.title}</h2>
          </div>
          <button ref={closeRef} type="button" onClick={closeInspector} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:h-11 max-md:w-11" aria-label="Inspector sluiten (Esc)" title="Sluiten (Esc)">
            <X size={15} />
          </button>
        </div>
        <div key={shown.id} className="pb-inspector-body min-h-0 flex-1 overflow-y-auto px-5 py-4 text-sm">{shown.body}</div>
      </aside>
    </>
  );
};

const AppLayout = ({ children }: AppLayoutProps) => {
  const location = useLocation();
  const { closeInspector } = useExperience();
  const isMobile = useIsMobile();
  const projectId = getProjectIdFromPath(location.pathname);
  // Inside a project the top bar and page header carry a tint of that project's colour.
  const livery = React.useMemo(() => projectId ? { "--pb-livery": projectSign(projectId).color } as React.CSSProperties : undefined, [projectId]);
  const contentRef = React.useRef<HTMLDivElement>(null);
  const firstRender = React.useRef(true);
  React.useEffect(() => { closeInspector(); }, [closeInspector, location.pathname]);

  // Page transition: the new page settles in with a short fade and lift. It animates
  // the existing element (no remount), so page state and data stay intact.
  React.useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    const element = contentRef.current;
    if (!element || !motionAllowed() || typeof element.animate !== "function") return;
    element.animate([{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: "cubic-bezier(.2,.7,.2,1)" });
  }, [location.pathname]);

  return (
    <div data-livery={projectId ? "" : undefined} style={livery} className="flex h-screen h-dvh w-full min-w-0 overflow-hidden bg-background">
      <a
        href="#projectbrain-main"
        className="fixed left-4 top-4 z-[100] -translate-y-24 rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground transition-transform focus:translate-y-0"
      >
        Ga naar hoofdinhoud
      </a>
      <NavigationToneReporter />
      {isMobile ? <MobileNavigation /> : null}
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <Header />
        <div className="relative z-[1] flex min-h-0 min-w-0 flex-1">
          <main id="projectbrain-main" tabIndex={-1} data-projectbrain-main="true" className="w-full min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-4 pb-28 pt-6 outline-none md:px-8 md:pt-8 lg:px-10 lg:pb-12 lg:pt-8">
            <div ref={contentRef} className="mx-auto w-full min-w-0 max-w-[1320px] animate-fade-in min-[1800px]:max-w-[1480px]">
              {children}
            </div>
          </main>
          <Inspector />
        </div>
      </div>
    </div>
  );
};

export default AppLayout;
