"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type ActionGroupProps = {
  primary?: ReactNode;
  secondary?: ReactNode;
  danger?: ReactNode;
  note?: ReactNode;
  className?: string;
};

export const ActionGroup = ({ primary, secondary, danger, note, className }: ActionGroupProps) => (
  <div className={cn("space-y-3 rounded-lg border bg-background/80 p-3", className)}>
    {primary ? (
      <div className="flex flex-wrap gap-2" aria-label="Primary actions">
        {primary}
      </div>
    ) : null}

    {secondary ? (
      <div className="flex flex-wrap gap-2 border-t pt-3" aria-label="Secondary actions">
        {secondary}
      </div>
    ) : null}

    {danger ? (
      <div className="flex flex-wrap items-center gap-2 border-t border-destructive/20 pt-3" aria-label="Archive and risk actions">
        <span className="text-xs font-medium text-destructive">Risk actions</span>
        {danger}
      </div>
    ) : null}

    {note ? <p className="border-t pt-3 text-xs leading-5 text-muted-foreground">{note}</p> : null}
  </div>
);
