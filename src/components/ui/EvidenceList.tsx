"use client";

import React from "react";
import { FileCode, Layout, Hash, Settings } from "lucide-react";
import { CodeEvidence } from "@/shared/lib/model";

interface EvidenceListProps {
  items: CodeEvidence[];
}

export const EvidenceList = ({ items }: EvidenceListProps) => {
  const getIcon = (type: string) => {
    switch (type) {
      case "Logic": return <FileCode size={14} className="text-blue-500" />;
      case "UI": return <Layout size={14} className="text-purple-500" />;
      case "Hook": return <Hash size={14} className="text-green-500" />;
      case "Config": return <Settings size={14} className="text-slate-500" />;
      default: return <FileCode size={14} />;
    }
  };

  return (
    <div className="space-y-2">
      <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">Code Evidence</h4>
      <div className="grid gap-2">
        {items.map((item, idx) => (
          <div key={idx} className="flex items-center justify-between p-2 rounded-md bg-muted/30 border border-border/50 text-xs">
            <div className="flex items-center gap-2 truncate">
              {getIcon(item.type)}
              <span className="font-mono truncate">{item.file}</span>
            </div>
            <span className="text-muted-foreground shrink-0 ml-2">L{item.lines}</span>
          </div>
        ))}
      </div>
    </div>
  );
};