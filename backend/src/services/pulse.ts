export type PulseEvent = { at: string; kind: string; title: string; summary: string; meaningful?: boolean };

export const buildPulse = (events: PulseEvent[], now = Date.now(), windowMs = 7 * 24 * 60 * 60_000) => {
  const recent = events.filter((event) => event.meaningful !== false && now - Date.parse(event.at) <= windowMs).sort((left, right) => right.at.localeCompare(left.at));
  const completed = recent.filter((event) => /complete|merged|delivered|resolved|deployed|released|verified|passed/i.test(`${event.kind} ${event.title}`));
  const blockers = recent.filter((event) => /block|fail|stalled|recover/i.test(`${event.kind} ${event.title} ${event.summary}`));
  const active = recent.filter((event) => /running|started|claim|execut/i.test(`${event.kind} ${event.title}`));
  return {
    generatedAt: new Date(now).toISOString(),
    windowMs,
    counts: { meaningful: recent.length, completed: completed.length, active: active.length, blockers: blockers.length },
    completed: completed.slice(0, 5),
    active: active.slice(0, 5),
    blockers: blockers.slice(0, 5),
    nextLikelyAction: blockers[0]?.summary ?? active[0]?.summary ?? completed[0]?.summary ?? "Inspect the current project state for the next runnable action.",
  };
};
