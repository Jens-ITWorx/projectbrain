"use client";

import React from "react";
import { CheckCircle2, Bug, Layers, MessageSquare, Clock } from "lucide-react";
import { useProject } from "@/shared/contexts/ProjectContext";

const iconByType: Record<string, React.ComponentType<{ size?: number }>> = {
  feature: Layers,
  bug: Bug,
  decision: MessageSquare,
  sync: CheckCircle2,
};

const colorByType: Record<string, string> = {
  feature: "text-blue-500",
  bug: "text-destructive",
  decision: "text-green-500",
  sync: "text-primary",
};

const bgByType: Record<string, string> = {
  feature: "bg-blue-50",
  bug: "bg-destructive/10",
  decision: "bg-green-50",
  sync: "bg-primary/10",
};

const ProjectTimeline = () => {
  const { timelineActivities } = useProject();

  if (timelineActivities.length === 0) {
    return <p className="text-xs text-muted-foreground">No recent activity yet.</p>;
  }

  return (
    <div className="space-y-6">
      {timelineActivities.map((activity, idx) => {
        const ActivityIcon = iconByType[activity.type] || Clock;
        const iconColor = colorByType[activity.type] || "text-muted-foreground";
        const iconBg = bgByType[activity.type] || "bg-muted/20";

        return (
          <div key={activity.id} className="relative flex gap-4">
            {idx !== timelineActivities.length - 1 && <div className="absolute left-5 top-10 bottom-[-24px] w-px bg-border" />}
            <div className={`shrink-0 w-10 h-10 rounded-full flex items-center justify-center ${iconBg} ${iconColor}`}>
              <ActivityIcon size={18} />
            </div>
            <div className="flex-1 pt-1 pb-4">
              <div className="flex items-center justify-between mb-1">
                <h4 className="text-sm font-semibold">{activity.title}</h4>
                <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                  <Clock size={10} /> {activity.time}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">{activity.description}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default ProjectTimeline;
