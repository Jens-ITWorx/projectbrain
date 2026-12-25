"use client";

import React from "react";

/**
 * Interface-wide experience state for the Netkaart design contract:
 * - motion: real on/off switch; "off" pauses every CSS animation loop via
 *   `html[data-motion="off"]` (see globals.css).
 * - presentation: high-contrast mode via `html[data-presentation="on"]`.
 * - system tone: the state the current screen reports, so the status in the header
 *   follows the same data the user is looking at (one source of truth).
 * - inspector: a fixed side column for details, closed with Esc.
 */

export type SystemTone = "idle" | "running" | "waiting" | "attention" | "fault" | "unknown";

export type InspectorContent = {
  id: string;
  kicker?: string;
  title: string;
  body: React.ReactNode;
};

export type ToneAction = { label: string; route: string };

type ExperienceContextValue = {
  motion: boolean;
  setMotion: (value: boolean) => void;
  presentation: boolean;
  setPresentation: (value: boolean) => void;
  tone: SystemTone;
  setTone: (value: SystemTone | undefined) => void;
  /** Background tone for the active context (e.g. the open project); a page tone wins over it. */
  setBaseTone: (value: SystemTone) => void;
  /** Where the status strip leads when the tone is clicked (the active project's next step). */
  toneAction?: ToneAction;
  setToneAction: (value: ToneAction | undefined) => void;
  inspector?: InspectorContent;
  openInspector: (content: InspectorContent) => void;
  closeInspector: () => void;
};

const MOTION_KEY = "projectbrain:ui:motion:v1";
const PRESENTATION_KEY = "projectbrain:ui:presentation:v1";

const readFlag = (key: string): boolean | undefined => {
  try {
    const value = window.localStorage.getItem(key);
    return value === "on" ? true : value === "off" ? false : undefined;
  } catch {
    return undefined;
  }
};

const writeFlag = (key: string, value: boolean) => {
  try {
    window.localStorage.setItem(key, value ? "on" : "off");
  } catch {
    // The preference still applies for this session.
  }
};

const prefersReducedMotion = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const ExperienceContext = React.createContext<ExperienceContextValue | undefined>(undefined);

export const ExperienceProvider = ({ children }: { children: React.ReactNode }) => {
  const [motion, setMotionState] = React.useState(() => readFlag(MOTION_KEY) ?? !prefersReducedMotion());
  const [presentation, setPresentationState] = React.useState(() => readFlag(PRESENTATION_KEY) ?? false);
  const [pageTone, setTone] = React.useState<SystemTone>();
  const [baseTone, setBaseTone] = React.useState<SystemTone>("unknown");
  const [toneAction, setToneAction] = React.useState<ToneAction>();
  const tone = // A page that could not confirm its state says so; the menu must not fill that in.
  pageTone ?? baseTone;
  const [inspector, setInspector] = React.useState<InspectorContent>();

  React.useEffect(() => {
    document.documentElement.dataset.motion = motion ? "on" : "off";
  }, [motion]);
  React.useEffect(() => {
    document.documentElement.dataset.presentation = presentation ? "on" : "off";
  }, [presentation]);
  React.useEffect(() => {
    document.documentElement.dataset.tone = tone;
  }, [tone]);

  React.useEffect(() => {
    if (!inspector) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) setInspector(undefined);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inspector]);

  const setMotion = React.useCallback((next: boolean) => { setMotionState(next); writeFlag(MOTION_KEY, next); }, []);
  const setPresentation = React.useCallback((next: boolean) => { setPresentationState(next); writeFlag(PRESENTATION_KEY, next); }, []);
  const openInspector = React.useCallback((content: InspectorContent) => setInspector(content), []);
  const closeInspector = React.useCallback(() => setInspector(undefined), []);

  const value = React.useMemo<ExperienceContextValue>(() => ({
    motion, setMotion, presentation, setPresentation, tone, setTone, setBaseTone, toneAction, setToneAction, inspector, openInspector, closeInspector,
  }), [closeInspector, inspector, motion, openInspector, presentation, setMotion, setPresentation, tone, toneAction]);

  return <ExperienceContext.Provider value={value}>{children}</ExperienceContext.Provider>;
};

const fallback: ExperienceContextValue = {
  motion: false,
  setMotion: () => undefined,
  presentation: false,
  setPresentation: () => undefined,
  tone: "unknown",
  setTone: () => undefined,
  setBaseTone: () => undefined,
  setToneAction: () => undefined,
  openInspector: () => undefined,
  closeInspector: () => undefined,
};

export const useExperience = () => React.useContext(ExperienceContext) ?? fallback;

/** Lets the visible screen report the system state it shows; resets on unmount. */
export const useReportSystemTone = (tone: SystemTone | undefined) => {
  const { setTone } = useExperience();
  React.useEffect(() => {
    if (!tone) return;
    setTone(tone);
    return () => setTone(undefined);
  }, [setTone, tone]);
};

/** Render-anywhere variant of useReportSystemTone for values computed after early returns. */
export const SystemToneReporter = ({ tone }: { tone: SystemTone | undefined }) => {
  useReportSystemTone(tone);
  return null;
};

/** Reports the background tone of the active context; page reporters take precedence. */
export const useReportBaseTone = (tone: SystemTone | undefined, action?: ToneAction) => {
  const { setBaseTone, setToneAction } = useExperience();
  const label = action?.label;
  const route = action?.route;
  React.useEffect(() => {
    if (!tone) return;
    setBaseTone(tone);
    setToneAction(label && route ? { label, route } : undefined);
    return () => { setBaseTone("unknown"); setToneAction(undefined); };
  }, [label, route, setBaseTone, setToneAction, tone]);
};
