"use client";

import React from "react";
import { InfoHint } from "@/components/ui/InfoHint";

interface PageHeaderProps {
  title: string;
  /** Explains the page. Shown on hover/focus of the info marker, and read as the title's description. */
  subtitle?: string;
  actions?: React.ReactNode;
  /** Short  micro-label above the title, e.g. "Project · WideFrog". */
  kicker?: React.ReactNode;
  /** Stays on the project colour below the title, e.g. the delivery line. */
  children?: React.ReactNode;
}

/**
 * Page title block. Inside a project it continues the coloured top bar and shows
 * the sign of that project; elsewhere it is ink on paper. The explanatory subtitle is progressive disclosure: it
 * lives behind a small info marker instead of taking a permanent line.
 */
export const PageHeader = ({ title, subtitle, actions, kicker, children }: PageHeaderProps) => {
  return (
    <div className="pb-page-head">
    <div className="flex min-w-0 flex-col justify-between gap-5 md:flex-row md:items-end">
      <div className="min-w-0 max-w-[860px] space-y-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="pb-page-title">{title}</h1>
          {subtitle ? <InfoHint label={`Uitleg over ${title}`}>{subtitle}</InfoHint> : null}
        </div>
        {kicker ? <p className="pb-label">{kicker}</p> : null}
      </div>
      {actions && <div className="flex w-full min-w-0 flex-wrap items-center gap-2 md:w-auto md:flex-nowrap md:justify-end">{actions}</div>}
    </div>
    {children ? <div className="mt-6">{children}</div> : null}
    </div>
  );
};
