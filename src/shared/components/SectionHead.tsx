import type React from "react";

export const SectionHead = ({ id, title, aside }: { id: string; title: string; aside?: React.ReactNode }) => (
  <div className="pb-section-head">
    <h2 id={id} className="pb-section-title">{title}</h2>
    {aside}
  </div>
);
