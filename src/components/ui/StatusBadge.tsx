"use client";

import React from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/shared/lib/utils";

interface StatusBadgeProps {
  status: "Todo" | "In Progress" | "Done";
  className?: string;
}

export const StatusBadge = ({ status, className }: StatusBadgeProps) => {
  const variants = {
    Todo: "border-border text-muted-foreground",
    "In Progress": "border-info/40 bg-info/10 text-info",
    Done: "border-info/30 text-info",
  };

  return (
    <Badge variant="outline" className={cn("font-medium", variants[status], className)}>
      {status}
    </Badge>
  );
};