export type FindingRemediationInput = {
  status: "new" | "triaged" | "issue_open" | "investigating" | "planned" | "fixing" | "verifying" | "resolved" | "regressed" | "suppressed";
  deliveryStatus?: string;
  approvalState?: string;
};

export type FindingRemediationPresentation = {
  state: "triage" | "working" | "needs_decision" | "resolved" | "suppressed";
  label: string;
  detail: string;
  requiresHumanAttention: boolean;
};

/** User-facing remediation truth. A finding only enters attention when its
 * actual delivery requires an approval; ordinary analysis and retries do not. */
export const getFindingRemediationPresentation = (finding: FindingRemediationInput): FindingRemediationPresentation => {
  if (finding.status === "resolved") return { state: "resolved", label: "Opgelost", detail: "De oplossing is gevalideerd met nieuw bewijs.", requiresHumanAttention: false };
  if (finding.status === "suppressed") return { state: "suppressed", label: "Bewaakt als uitzondering", detail: "Deze uitzondering blijft auditbaar en wordt bij regressie opnieuw beoordeeld.", requiresHumanAttention: false };
  if (finding.approvalState === "pending" || finding.deliveryStatus === "awaiting_approval") return { state: "needs_decision", label: "Beslissing nodig", detail: "ProjectBrain heeft een expliciete goedkeuring nodig voordat het deze oplossing veilig uitvoert.", requiresHumanAttention: true };
  if (["fixing", "verifying"].includes(finding.status) || ["executing", "validating", "pull_request_open"].includes(finding.deliveryStatus ?? "")) return { state: "working", label: "Wordt opgelost", detail: "Deze bevinding wordt in de huidige uitvoering opgelost en gevalideerd.", requiresHumanAttention: false };
  return { state: "triage", label: "Wordt beoordeeld", detail: "ProjectBrain bundelt bewijs en kiest een veilige vervolgstap; er is nog geen menselijke actie nodig.", requiresHumanAttention: false };
};
