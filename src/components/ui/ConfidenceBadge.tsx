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
    if (score >= 90) return "text-green-600 bg-green-50 border-green-200";
    if (score >= 70) return "text-blue-600 bg-blue-50 border-blue-200";
    return "text-amber-600 bg-amber-50 border-amber-200";
  };

  return (
    <Badge variant="outline" className={cn("flex items-center gap-1 px-1.5 py-0.5 font-mono text-[10px]", getColor(confidence), className)}>
      <Brain size={10} />
      {confidence}%
    </Badge>
  );
};