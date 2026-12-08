import type {
  BrowserBridgeParsedResponse,
  BrowserBridgePayload,
  BrowserBridgeTarget,
  BrowserBridgeTransferMode,
  CodexSessionPack,
  Project,
} from "@/shared/lib/model";
import { formatCodexSessionPackJson, formatCodexSessionPackMarkdown } from "@/shared/lib/codexSessionPack";
import { formatImportableFeedbackTemplate } from "@/shared/lib/codexSessionPackExport";

const bridgeId = (projectId: string, sessionPackId: string) =>
  `browser-bridge-${projectId}-${sessionPackId}-${Date.now()}`;

const targetLabel: Record<BrowserBridgeTarget, string> = {
  chatgpt: "ChatGPT",
  "codex-web": "Codex web",
  manual: "Manual browser",
};

export const browserBridgeSafetyCopy = [
  "No API cost: this bridge uses your existing browser session only.",
  "You remain in control: ProjectBrain prepares text and parses pasted responses.",
  "ProjectBrain does not read cookies, tokens, hidden browser state or login data.",
  "Execution evidence still requires review before it can become accepted project truth.",
];

export const buildChatGptUrl = () => "https://chatgpt.com/";

export const buildCodexUrl = () => "https://chatgpt.com/codex";

export const createBrowserBridgePayload = (
  project: Project,
  sessionPackId: string,
  target: BrowserBridgeTarget = "chatgpt",
  transferMode: BrowserBridgeTransferMode = "copy-paste",
): BrowserBridgePayload | undefined => {
  const pack = (project.codexSessionPacks ?? []).find((item) => item.id === sessionPackId && !item.archived);
  if (!pack) return undefined;
  const now = new Date().toISOString();
  const id = bridgeId(project.id, pack.id);
  const sessionPackMarkdown = formatCodexSessionPackMarkdown(pack);
  const sessionPackJson = formatCodexSessionPackJson(pack);
  const feedbackTemplate = formatImportableFeedbackTemplate(pack);
  const promptText = formatBrowserBridgePrompt({
    id,
    projectId: project.id,
    projectName: project.name,
    createdAt: now,
    title: `${pack.title} browser bridge`,
    target,
    transferMode,
    linkedSessionPackId: pack.id,
    linkedHandoffId: pack.linkedHandoffId,
    promptText: "",
    sessionPackMarkdown,
    sessionPackJson,
    feedbackTemplate,
    validationCommands: pack.validationPlan.requiredCommands,
    safetyNotes: browserBridgeSafetyCopy,
    noApiCostCopy: [
      "No API cost",
      "Uses your browser session",
      "You remain in control",
      "ProjectBrain only prepares prompts and parses pasted responses",
      "Execution evidence still requires review",
    ],
  });

  return {
    id,
    projectId: project.id,
    projectName: project.name,
    createdAt: now,
    title: `${pack.title} browser bridge`,
    target,
    transferMode,
    linkedSessionPackId: pack.id,
    linkedHandoffId: pack.linkedHandoffId,
    promptText,
    sessionPackMarkdown,
    sessionPackJson,
    feedbackTemplate,
    validationCommands: pack.validationPlan.requiredCommands,
    safetyNotes: browserBridgeSafetyCopy,
    noApiCostCopy: [
      "No API cost",
      "Uses your browser session",
      "You remain in control",
      "ProjectBrain only prepares prompts and parses pasted responses",
      "Execution evidence still requires review",
    ],
  };
};

export const formatBrowserBridgePrompt = (payload: BrowserBridgePayload) => [
  `# ${payload.title}`,
  "",
  "This prompt was generated from a ProjectBrain context/session pack for browser-assisted execution.",
  "",
  "## Browser Bridge boundary",
  ...payload.safetyNotes.map((note) => `- ${note}`),
  "",
  "## Operator instructions",
  `- Target: ${targetLabel[payload.target]}`,
  `- Transfer mode: ${payload.transferMode}`,
  "- Work only inside the session-pack boundary below.",
  "- Return your final answer using the feedback template at the end.",
  "- Include changed files, validation commands, warnings, unresolved issues and what was not changed.",
  "- Do not claim live repository truth; report only what you did or could not do in this browser session.",
  "",
  payload.sessionPackMarkdown,
  "",
  "## Required response format",
  payload.feedbackTemplate,
].join("\n");

export const formatBrowserBridgeJson = (payload: BrowserBridgePayload) =>
  JSON.stringify(
    {
      ...payload,
      boundary: {
        noApiCost: true,
        userControlledBrowserSession: true,
        hiddenAutomation: false,
        cookieOrTokenAccess: false,
        evidenceRequiresReview: true,
      },
    },
    null,
    2,
  );

export const formatBridgeInstructionsMarkdown = (payload: BrowserBridgePayload) => [
  `# Browser Bridge instructions: ${payload.title}`,
  "",
  "## Safety model",
  ...payload.safetyNotes.map((note) => `- ${note}`),
  "",
  "## Steps",
  "1. Copy the browser prompt from ProjectBrain.",
  `2. Open ${targetLabel[payload.target]} in your own browser session.`,
  "3. Paste the prompt manually, review it, then submit it yourself.",
  "4. Copy the final assistant response.",
  "5. Paste the response back into ProjectBrain Browser Bridge.",
  "6. Create Execution Feedback as draft/needs-review evidence.",
  "",
  "## Linked session pack",
  `- Project: ${payload.projectName}`,
  `- Session pack: ${payload.linkedSessionPackId}`,
  `- Handoff: ${payload.linkedHandoffId ?? "none"}`,
  "",
  "## Required validations",
  ...(payload.validationCommands.length ? payload.validationCommands.map((command) => `- \`${command}\``) : ["- No required validation commands were present in the session pack."]),
].join("\n");

export const parseBrowserBridgeResponse = (responseText: string): BrowserBridgeParsedResponse => {
  const trimmed = responseText.trim();
  const lines = trimmed.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const summary = lines.find((line) => line.length > 30 && !line.startsWith("#")) ?? "Browser bridge response pasted for review.";
  const warnings = lines
    .filter((line) => /warning|risk|failed|blocked|not run|unresolved|remaining|could not/i.test(line))
    .map((line) => line.replace(/^[-*]\s*/, ""))
    .slice(0, 12);

  return {
    title: summary.slice(0, 80),
    summary,
    rawReport: trimmed,
    warnings,
    suggestedStatus: "needs-review",
  };
};

export const getBrowserBridgeTargetUrl = (target: BrowserBridgeTarget) => {
  if (target === "codex-web") return buildCodexUrl();
  if (target === "chatgpt") return buildChatGptUrl();
  return "";
};

export const getBrowserBridgeTargetLabel = (target: BrowserBridgeTarget) => targetLabel[target];
