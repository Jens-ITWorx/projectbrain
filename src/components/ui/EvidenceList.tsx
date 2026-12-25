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
      case "Logic": return <FileCode size={14} className="text-info" />;
      case "UI": return <Layout size={14} className="text-foreground" />;
      case "Hook": return <Hash size={14} className="text-info" />;
      case "Config": return <Settings size={14} className="text-slate-500" />;
      default: return <FileCode size={14} />;
    }
  };

  return (
    <div className="space-y-2">
      <h4 className="text-xs font-semibold text-muted-foreground mb-3">Codebewijs</h4>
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