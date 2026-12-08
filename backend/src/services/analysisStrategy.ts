export type AnalysisStrategy = "diff" | "targeted" | "full";

export type AnalysisStrategyInput = {
  changedPaths?: string[];
  lastFullScanAt?: string;
  activeFindingCount?: number;
  now?: number;
  staleAfterMs?: number;
  budgetItems?: number;
};

export type AnalysisPlan = { strategy: AnalysisStrategy; reason: string; estimatedScope: "changed-area" | "repository" | "portfolio"; budgetItems: number };

export const chooseAnalysisStrategy = (input: AnalysisStrategyInput): AnalysisPlan => {
  const changedPaths = [...new Set((input.changedPaths ?? []).map((path) => path.trim()).filter(Boolean))];
  const now = input.now ?? Date.now();
  const staleAfterMs = input.staleAfterMs ?? 7 * 24 * 60 * 60 * 1000;
  const lastFull = input.lastFullScanAt ? Date.parse(input.lastFullScanAt) : Number.NaN;
  const fullScanStale = !Number.isFinite(lastFull) || now - lastFull > staleAfterMs;
  const budgetItems = Math.max(1, input.budgetItems ?? (changedPaths.length ? Math.min(changedPaths.length, 40) : 50));
  if (changedPaths.length && changedPaths.length <= 80) return { strategy: "diff", reason: `Analyseer ${changedPaths.length} gewijzigde paden eerst; breid alleen uit als findings daarom vragen.`, estimatedScope: "changed-area", budgetItems };
  if (!fullScanStale && (input.activeFindingCount ?? 0) > 0) return { strategy: "targeted", reason: "De volledige scan is recent; richt de volgende run op bekende risicogebieden en hun regressies.", estimatedScope: "repository", budgetItems };
  if (!fullScanStale) return { strategy: "targeted", reason: "De volledige scan is recent; voer een begrensde vervolgscan uit voordat opnieuw alles wordt gelezen.", estimatedScope: "repository", budgetItems };
  return { strategy: "full", reason: "Er is geen recente volledige scan beschikbaar; verifieer de standaardbranch opnieuw.", estimatedScope: "portfolio", budgetItems };
};

export const findingFingerprint = (input: { ruleCode: string; path?: string; subject?: string; message?: string }) => {
  const normalize = (value: string | undefined) => (value ?? "").toLowerCase().replace(/\\/g, "/").replace(/\d+/g, "#").replace(/\s+/g, " ").trim();
  return [normalize(input.ruleCode), normalize(input.path), normalize(input.subject), normalize(input.message)].filter(Boolean).join("|");
};

export const groupFindingRootCauses = (findings: Array<{ fingerprint: string; ruleCode?: string; subject?: string; rootCause?: string }>) => {
  const groups = new Map<string, string[]>();
  for (const finding of findings) {
    const key = finding.rootCause?.trim() || `${finding.ruleCode ?? "unknown"}:${(finding.subject ?? finding.fingerprint).split(":")[0]}`;
    groups.set(key, [...(groups.get(key) ?? []), finding.fingerprint]);
  }
  return [...groups.entries()].map(([rootCause, fingerprints]) => ({ rootCause, fingerprints: [...new Set(fingerprints)] }));
};
