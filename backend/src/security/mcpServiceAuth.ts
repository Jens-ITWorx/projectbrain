import { timingSafeEqual } from "node:crypto";

export const isMcpHubServiceToken = (configured: string | undefined, presented: string | undefined) => {
  if (!configured || !presented) return false;
  const expected = Buffer.from(configured, "utf8");
  const actual = Buffer.from(presented, "utf8");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
};

export const mcpHubActor = (clientId: string | string[] | undefined) => {
  const value = Array.isArray(clientId) ? clientId[0] : clientId;
  const normalized = value?.trim().toLowerCase();
  return normalized && /^[a-z0-9][a-z0-9._:-]{0,79}$/.test(normalized) ? `mcp-hub:${normalized}` : "mcp-hub:service";
};
