import type { GiteaValidationSyncResult } from "@/shared/api/giteaApi";

export const getValidationSyncMessage = (result: GiteaValidationSyncResult): string => {
  if (result.validationPolicy?.validationMode === "protected_source") {
    const observed = result.branch && result.headSha ? ` voor ${result.branch} op head ${result.headSha.slice(0, 12)}` : "";
    const currentDeliveryHead = Boolean(observed && result.branch === result.delivery.spec.branch && result.headSha === result.delivery.spec.headSha);
    return currentDeliveryHead
      ? `Protected-sourcebeleid gecontroleerd${observed}; deze synchronisatie levert geen Actions-pass of verse PR-reviewattestatie.`
      : `Protected-sourcebeleid gecontroleerd${observed}; de geselecteerde opdrachthead is hiermee niet bevestigd. Er is geen Actions-pass of verse PR-reviewattestatie geleverd.`;
  }

  const { run, delivery } = result;
  const evidence = delivery.spec.validationEvidence;
  const exactSuccessfulRun = run
    && Number.isInteger(run.id) && run.id > 0
    && run.status === "completed" && run.conclusion === "success"
    && Boolean(run.head_sha)
    && run.head_branch === delivery.spec.branch
    && delivery.spec.headSha === run.head_sha
    && evidence?.provider === "gitea_actions"
    && evidence.runId === run.id
    && evidence.runNumber === run.run_number
    && evidence.url === run.html_url
    && evidence.workflowPath === run.path
    && evidence.headSha === run.head_sha
    && evidence.conclusion === "success";
  return exactSuccessfulRun
    ? `Gitea Actions-run #${run.run_number} is in deze synchronisatie als succesvol bevestigd voor exacte head ${run.head_sha.slice(0, 12)}.`
    : "Validatiebron gecontroleerd; er is geen actuele Gitea Actions-pass bevestigd.";
};
