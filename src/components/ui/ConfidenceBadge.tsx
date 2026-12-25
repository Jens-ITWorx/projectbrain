"use client";

import React from "react";
import { Badge } from "@/components/ui/badge";
import { Brain } from "lucide-react";
import { cn } from "@/shared/lib/utils";

interface ConfidenceBadgeProps {
  confidence: number;
  className?: string;
}

export const ConfidenceBadge = ({ confidence, className }: ConfidenceBadgeProps) => {
  const getColor = (score: number) => {
    if (score >= 90) return "text-info bg-info/10 border-info/30";
    if (score >= 70) return "text-info bg-info/10 border-info/30";
    return "text-warning bg-warning/10 border-warning/30";
  };

  return (
    <Badge variant="outline" className={cn("flex items-center gap-1 px-1.5 py-0.5 font-mono text-[10px]", getColor(confidence), className)}>
      <Brain size={10} />
      {confidence}%
    </Badge>
  );
};