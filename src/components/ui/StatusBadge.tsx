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
    Todo: "bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-100",
    "In Progress": "bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-50",
    Done: "bg-green-50 text-green-700 border-green-200 hover:bg-green-50",
  };

  return (
    <Badge variant="outline" className={cn("font-medium", variants[status], className)}>
      {status}
    </Badge>
  );
};