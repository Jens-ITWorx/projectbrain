import { afterEach, describe, expect, it, vi } from "vitest";
import { getAutoModeOperationalState } from "./autoModePresentation";
import type { AutoModeState } from "@/shared/api/autonomyApi";

const baseState = (): AutoModeState => ({
  version: 1,
  profile: "normal",
  enabled: true,
  status: "running",
  autoBrainstorm: true,
  maxBrainstormIterations: 5,
  maxConsecutiveFailures: 3,
  leaseMinutes: 30,
  maxWorkItemsPerRun: 8,
  maxRunMinutes: 45,
  maxRecoveryMinutes: 120,
  pauseAfterCurrent: false,
  runs: [],
  completedLeases: [],
  events: [],
  updatedAt: "2026-09-05T10:00:00.000Z",
  updatedBy: "system",
  roadmap: {
    id: "roadmap",
    title: "Roadmap",
    sourceMarkdown: "## Fase\n- [ ] Werk",
    status: "active",
    currentPhaseIndex: 0,
    importedAt: "2026-09-05T09:00:00.000Z",
    phases: [{
      id: "phase",
      title: "Fase",
      objective: "Werk afronden",
      status: "active",
      brainstormIterations: 0,
      brainstormConverged: false,
      validationFailures: 0,
      items: [{ id: "item", title: "Werk", status: "pending", attempts: 0 }],
    }],
  },
});

describe("Auto Mode presentation", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("does not imply that queued work is already being executed", () => {
    expect(getAutoModeOperationalState(baseState())).toMatchObject({
      label: "Klaar voor uitvoering",
      tone: "neutral",
    });
  });

  it("presents an active lease as actual work", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-05T10:15:00.000Z"));
    const state = baseState();
    state.activeLease = {
      token: "lease",
      kind: "implement",
      actor: "chatgpt",
      runId: "run",
      roadmapId: "roadmap",
      phaseId: "phase",
      itemId: "item",
      createdAt: "2026-09-05T10:00:00.000Z",
      expiresAt: "2026-09-05T10:30:00.000Z",
    };
    expect(getAutoModeOperationalState(state)).toMatchObject({
      label: "ProjectBrain werkt",
      headline: "Werk",
      tone: "active",
    });
  });

  it("keeps retryable technical blockers out of the human-decision wording", () => {
    const state = baseState();
    state.status = "blocked";
    state.blocker = {
      at: "2026-09-05T10:00:00.000Z",
      phaseId: "phase",
      itemId: "item",
      reason: "Temporary validation infrastructure failure",
      kind: "retryable",
      retryAt: "2026-09-05T11:00:00.000Z",
    };
    expect(getAutoModeOperationalState(state)).toMatchObject({
      label: "Herstel gepland",
      headline: "ProjectBrain probeert dit automatisch opnieuw",
      tone: "retry",
    });
  });

  it("uses human-decision wording only for human blockers", () => {
    const state = baseState();
    state.status = "blocked";
    state.blocker = {
      at: "2026-09-05T10:00:00.000Z",
      phaseId: "phase",
      reason: "Owner must choose between incompatible product directions",
      kind: "human",
    };
    expect(getAutoModeOperationalState(state)).toMatchObject({
      label: "Jouw beslissing nodig",
      tone: "blocked",
    });
  });
});
