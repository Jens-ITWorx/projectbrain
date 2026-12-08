import { describe, expect, it } from "vitest";
import { apiEnvelopeSchema, authSessionDataSchema, loginCredentialsSchema, mutationResponseSchema, successEnvelopeSchema } from "@projectbrain/contracts";
import { mockClient } from "./mockClient";

describe("canonical runtime contracts", () => {
  it("accepts a valid success envelope and rejects drifted metadata", () => {
    const schema = successEnvelopeSchema(mutationResponseSchema);
    expect(schema.safeParse({ data: { success: true, message: "Applied", affectedEntities: ["item-1"] }, meta: { requestId: "req-1", timestamp: "2026-07-29T18:00:00.000Z" } }).success).toBe(true);
    expect(apiEnvelopeSchema.safeParse({ data: {}, meta: { request_id: "drift", timestamp: "not-a-date" } }).success).toBe(false);
    expect(successEnvelopeSchema().safeParse({ meta: { requestId: "req-missing-data", timestamp: "2026-07-29T18:00:00.000Z" } }).success).toBe(false);
  });

  it("preserves canonical API errors instead of parsing them as data-less successes", () => {
    const envelope = apiEnvelopeSchema.parse({ error: { code: "INVALID_CREDENTIALS", message: "Invalid username or password" }, meta: { requestId: "req-login", timestamp: "2026-07-29T18:00:00.000Z" } });
    expect(envelope).toMatchObject({ error: { code: "INVALID_CREDENTIALS", message: "Invalid username or password" } });
  });

  it("shares authentication validation between browser and API", () => {
    expect(loginCredentialsSchema.safeParse({ username: "owner", password: "a-secure-password" }).success).toBe(true);
    expect(loginCredentialsSchema.safeParse({ username: "x", password: "short" }).success).toBe(false);
    expect(authSessionDataSchema.safeParse({ user: { id: "user-1", username: "owner", role: "owner" }, csrfToken: "a-long-enough-csrf-token-value", expiresAt: "2026-07-29T19:00:00.000Z" }).success).toBe(true);
  });

  it("holds the local client to the same canonical envelope boundary as HTTP", () => {
    const envelope = mockClient.projects.listProjects();
    expect(apiEnvelopeSchema.safeParse(envelope).success).toBe(true);
    expect(Array.isArray(envelope.data)).toBe(true);
  });
});
