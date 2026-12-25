import { z } from "zod";
import { parseGiteaMergePolicies } from "../integrations/gitea/mergePolicy.js";

const optionalEnvValue = <T extends z.ZodTypeAny>(schema: T) => z.preprocess(
  (value) => typeof value === "string" && value.trim() === "" ? undefined : value,
  schema.optional(),
);
const httpsUrl = z.string().url().refine((value) => new URL(value).protocol === "https:", "must use HTTPS");

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  HOST: z.string().min(1).default("0.0.0.0"),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .default("info"),
  DATABASE_URL: z.string().min(1).optional(),
  PROJECTBRAIN_DATA_SOURCE: z.enum(["fixture", "database"]).default("fixture"),
  PROJECTBRAIN_OWNER_USERNAME: z.string().trim().min(3).max(80),
  PROJECTBRAIN_OWNER_PASSWORD: z.string().min(12).max(256),
  PROJECTBRAIN_AUTH_SECRET: z.string().min(32),
  PROJECTBRAIN_SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(720).default(24),
  PROJECTBRAIN_TRUST_PROXY: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
  PROJECTBRAIN_GITEA_URL: z.string().url().optional(),
  PROJECTBRAIN_GITEA_TOKEN: z.string().min(20).optional(),
  PROJECTBRAIN_GITEA_WRITE_TOKEN: z.string().min(20).optional(),
  PROJECTBRAIN_GITEA_MERGE_POLICIES_JSON: z.string().max(65_536).default("[]"),
  PROJECTBRAIN_APPOPS_MCP_URL: optionalEnvValue(httpsUrl),
  PROJECTBRAIN_APPOPS_MCP_TOKEN: optionalEnvValue(z.string().min(24).max(512)),
  PROJECTBRAIN_GITEA_WEBHOOK_SECRET: optionalEnvValue(z.string().min(24).max(512)),
  PROJECTBRAIN_MCP_ENABLED: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
  PROJECTBRAIN_MCP_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(60).max(5_000).default(1_200),
  PROJECTBRAIN_PUBLIC_URL: z.string().url().optional(),
  PROJECTBRAIN_HUB_SERVICE_TOKEN: optionalEnvValue(z.string().min(32).max(512)),
  PROJECTBRAIN_ENTRA_TENANT_ID: optionalEnvValue(z.string().uuid()),
  PROJECTBRAIN_ENTRA_CLIENT_ID: optionalEnvValue(z.string().uuid()),
  PROJECTBRAIN_ENTRA_CLIENT_SECRET: optionalEnvValue(z.string().min(16)),
  PROJECTBRAIN_ANALYSIS_WORKER_PORT: z.coerce.number().int().min(1024).max(65535).default(4001),
  PROJECTBRAIN_ANALYSIS_POLL_MS: z.coerce.number().int().min(250).max(60_000).default(5_000),
  // "separate" runs the analysis worker as its own process (compose service);
  // "embedded" runs the same loop inside the API process, which saves a second
  // V8 heap and Prisma engine. New jobs wake an embedded worker in-process.
  PROJECTBRAIN_ANALYSIS_WORKER_MODE: z.enum(["separate", "embedded"]).default("separate"),
  // Idle polling backs off up to this interval; new jobs wake the worker
  // directly (embedded) or via PROJECTBRAIN_ANALYSIS_WORKER_WAKE_URL, so the
  // poll is only a safety net. The heartbeat is written on its own interval
  // and stays fresh independently of this value.
  PROJECTBRAIN_ANALYSIS_IDLE_POLL_MAX_MS: z.coerce.number().int().min(1_000).max(300_000).default(60_000),
  PROJECTBRAIN_ANALYSIS_WORKER_WAKE_URL: z.string().url().optional(),
  PROJECTBRAIN_ANALYSIS_BATCH_SIZE: z.coerce.number().int().min(1).max(10).default(5),
  PROJECTBRAIN_ANALYSIS_REPOSITORY_CONCURRENCY: z.coerce.number().int().min(1).max(2).default(2),
  PROJECTBRAIN_ANALYSIS_JOB_TIMEOUT_SECONDS: z.coerce.number().int().min(60).max(3_600).default(1_800),
  PROJECTBRAIN_ANALYSIS_STALE_SECONDS: z.coerce.number().int().min(60).max(7_200).default(300),
  PROJECTBRAIN_ANALYSIS_SCHEDULE_MINUTES: z.coerce.number().int().min(0).max(43_200).default(1_440),
  PROJECTBRAIN_AUTO_ONBOARD_REPOSITORIES: z.enum(["true", "false"]).default("true").transform((value) => value === "true"),
  PROJECTBRAIN_REPOSITORY_RECONCILE_SECONDS: z.coerce.number().int().min(15).max(3_600).default(300),
  // An ordinary ChatGPT Chat task runs the autonomous executor hourly through
  // the ProjectBrain MCP plug-in. Keep a 30-minute grace window so ordinary
  // scheduler jitter does not make a healthy executor appear disconnected.
  PROJECTBRAIN_AUTONOMY_EXECUTOR_STALE_SECONDS: z.coerce.number().int().min(60).max(86_400).default(5_400),
  PROJECTBRAIN_RUNNER_CLAIM_STALL_SECONDS: z.coerce.number().int().min(30).max(3_600).default(120),
  // 0 keeps audit, activity and published outbox history forever (default).
  PROJECTBRAIN_EVENT_RETENTION_DAYS: z.coerce.number().int().min(0).max(3_650).default(0),
});

export type AppEnv = z.infer<typeof envSchema>;

const productionPlaceholderValues = new Set([
  "replace-with-a-unique-password-of-at-least-12-characters",
  "replace-with-at-least-32-random-characters",
  "replace-with-a-unique-postgres-password",
  "projectbrain",
  "password",
  "changeme",
  "adminadminadmin",
]);

const assertProductionSecret = (name: string, value: string) => {
  const normalized = value.trim().toLowerCase();
  if (productionPlaceholderValues.has(normalized) || normalized.startsWith("replace-with-")) {
    throw new Error(`${name} must not use a placeholder or known insecure default in production.`);
  }
};

const assertProductionDatabaseUrl = (value: string) => {
  const url = new URL(value);
  const password = decodeURIComponent(url.password || "");
  // External PostgreSQL deployments may authenticate outside the URL. When an
  // inline password is supplied, however, it must never be a shipped default.
  if (password) assertProductionSecret("DATABASE_URL database password", password);
};

export const loadEnv = (
  input: NodeJS.ProcessEnv = process.env,
): AppEnv => {
  const parsed = envSchema.parse({
    NODE_ENV: input.NODE_ENV,
    PORT: input.PORT,
    HOST: input.HOST,
    LOG_LEVEL: input.LOG_LEVEL,
    DATABASE_URL: input.DATABASE_URL,
    PROJECTBRAIN_DATA_SOURCE: input.PROJECTBRAIN_DATA_SOURCE,
    PROJECTBRAIN_OWNER_USERNAME: input.PROJECTBRAIN_OWNER_USERNAME,
    PROJECTBRAIN_OWNER_PASSWORD: input.PROJECTBRAIN_OWNER_PASSWORD,
    PROJECTBRAIN_AUTH_SECRET: input.PROJECTBRAIN_AUTH_SECRET,
    PROJECTBRAIN_SESSION_TTL_HOURS: input.PROJECTBRAIN_SESSION_TTL_HOURS,
    PROJECTBRAIN_TRUST_PROXY: input.PROJECTBRAIN_TRUST_PROXY,
    PROJECTBRAIN_GITEA_URL: input.PROJECTBRAIN_GITEA_URL,
    PROJECTBRAIN_GITEA_TOKEN: input.PROJECTBRAIN_GITEA_TOKEN,
    PROJECTBRAIN_GITEA_WRITE_TOKEN: input.PROJECTBRAIN_GITEA_WRITE_TOKEN,
    PROJECTBRAIN_GITEA_MERGE_POLICIES_JSON: input.PROJECTBRAIN_GITEA_MERGE_POLICIES_JSON,
    PROJECTBRAIN_APPOPS_MCP_URL: input.PROJECTBRAIN_APPOPS_MCP_URL,
    PROJECTBRAIN_APPOPS_MCP_TOKEN: input.PROJECTBRAIN_APPOPS_MCP_TOKEN,
    PROJECTBRAIN_GITEA_WEBHOOK_SECRET: input.PROJECTBRAIN_GITEA_WEBHOOK_SECRET,
    PROJECTBRAIN_MCP_ENABLED: input.PROJECTBRAIN_MCP_ENABLED,
    PROJECTBRAIN_MCP_RATE_LIMIT_PER_MINUTE: input.PROJECTBRAIN_MCP_RATE_LIMIT_PER_MINUTE,
    PROJECTBRAIN_PUBLIC_URL: input.PROJECTBRAIN_PUBLIC_URL,
    PROJECTBRAIN_HUB_SERVICE_TOKEN: input.PROJECTBRAIN_HUB_SERVICE_TOKEN,
    PROJECTBRAIN_ENTRA_TENANT_ID: input.PROJECTBRAIN_ENTRA_TENANT_ID,
    PROJECTBRAIN_ENTRA_CLIENT_ID: input.PROJECTBRAIN_ENTRA_CLIENT_ID,
    PROJECTBRAIN_ENTRA_CLIENT_SECRET: input.PROJECTBRAIN_ENTRA_CLIENT_SECRET,
    PROJECTBRAIN_ANALYSIS_WORKER_PORT: input.PROJECTBRAIN_ANALYSIS_WORKER_PORT,
    PROJECTBRAIN_ANALYSIS_POLL_MS: input.PROJECTBRAIN_ANALYSIS_POLL_MS,
    PROJECTBRAIN_ANALYSIS_WORKER_MODE: input.PROJECTBRAIN_ANALYSIS_WORKER_MODE,
    PROJECTBRAIN_ANALYSIS_IDLE_POLL_MAX_MS: input.PROJECTBRAIN_ANALYSIS_IDLE_POLL_MAX_MS,
    PROJECTBRAIN_ANALYSIS_WORKER_WAKE_URL: input.PROJECTBRAIN_ANALYSIS_WORKER_WAKE_URL,
    PROJECTBRAIN_ANALYSIS_BATCH_SIZE: input.PROJECTBRAIN_ANALYSIS_BATCH_SIZE,
    PROJECTBRAIN_ANALYSIS_REPOSITORY_CONCURRENCY: input.PROJECTBRAIN_ANALYSIS_REPOSITORY_CONCURRENCY,
    PROJECTBRAIN_ANALYSIS_JOB_TIMEOUT_SECONDS: input.PROJECTBRAIN_ANALYSIS_JOB_TIMEOUT_SECONDS,
    PROJECTBRAIN_ANALYSIS_STALE_SECONDS: input.PROJECTBRAIN_ANALYSIS_STALE_SECONDS,
    PROJECTBRAIN_ANALYSIS_SCHEDULE_MINUTES: input.PROJECTBRAIN_ANALYSIS_SCHEDULE_MINUTES,
    PROJECTBRAIN_AUTO_ONBOARD_REPOSITORIES: input.PROJECTBRAIN_AUTO_ONBOARD_REPOSITORIES,
    PROJECTBRAIN_REPOSITORY_RECONCILE_SECONDS: input.PROJECTBRAIN_REPOSITORY_RECONCILE_SECONDS,
    PROJECTBRAIN_AUTONOMY_EXECUTOR_STALE_SECONDS: input.PROJECTBRAIN_AUTONOMY_EXECUTOR_STALE_SECONDS,
    PROJECTBRAIN_RUNNER_CLAIM_STALL_SECONDS: input.PROJECTBRAIN_RUNNER_CLAIM_STALL_SECONDS,
    PROJECTBRAIN_EVENT_RETENTION_DAYS: input.PROJECTBRAIN_EVENT_RETENTION_DAYS,
  });

  parseGiteaMergePolicies(parsed.PROJECTBRAIN_GITEA_MERGE_POLICIES_JSON);

  if (parsed.NODE_ENV === "production" && !parsed.DATABASE_URL) {
    throw new Error("DATABASE_URL is required in production.");
  }

  if (parsed.PROJECTBRAIN_DATA_SOURCE === "database" && !parsed.DATABASE_URL) {
    throw new Error(
      "DATABASE_URL is required when PROJECTBRAIN_DATA_SOURCE=database.",
    );
  }

  if (parsed.PROJECTBRAIN_MCP_ENABLED && (!parsed.PROJECTBRAIN_GITEA_URL || !parsed.PROJECTBRAIN_GITEA_TOKEN || !parsed.PROJECTBRAIN_PUBLIC_URL)) {
    throw new Error("PROJECTBRAIN_GITEA_URL, PROJECTBRAIN_GITEA_TOKEN and PROJECTBRAIN_PUBLIC_URL are required when MCP is enabled.");
  }
  if (parsed.PROJECTBRAIN_ANALYSIS_WORKER_MODE === "embedded" && parsed.PROJECTBRAIN_DATA_SOURCE !== "database") {
    throw new Error("PROJECTBRAIN_DATA_SOURCE=database is required when PROJECTBRAIN_ANALYSIS_WORKER_MODE=embedded.");
  }

  if (parsed.PROJECTBRAIN_MCP_ENABLED && parsed.PROJECTBRAIN_DATA_SOURCE !== "database") {
    throw new Error("PROJECTBRAIN_DATA_SOURCE=database is required when MCP is enabled.");
  }
  if (parsed.NODE_ENV === "production" && parsed.PROJECTBRAIN_MCP_ENABLED && new URL(parsed.PROJECTBRAIN_PUBLIC_URL!).protocol !== "https:") {
    throw new Error("PROJECTBRAIN_PUBLIC_URL must use HTTPS when MCP is enabled in production.");
  }

  const entraValues = [parsed.PROJECTBRAIN_ENTRA_TENANT_ID, parsed.PROJECTBRAIN_ENTRA_CLIENT_ID, parsed.PROJECTBRAIN_ENTRA_CLIENT_SECRET];
  if (entraValues.some(Boolean) && !entraValues.every(Boolean)) {
    throw new Error("PROJECTBRAIN_ENTRA_TENANT_ID, PROJECTBRAIN_ENTRA_CLIENT_ID and PROJECTBRAIN_ENTRA_CLIENT_SECRET must be configured together.");
  }
  if (entraValues.every(Boolean) && (!parsed.PROJECTBRAIN_PUBLIC_URL || parsed.PROJECTBRAIN_DATA_SOURCE !== "database")) {
    throw new Error("PROJECTBRAIN_PUBLIC_URL and PROJECTBRAIN_DATA_SOURCE=database are required when Entra login is configured.");
  }
  if (parsed.NODE_ENV === "production" && entraValues.every(Boolean) && new URL(parsed.PROJECTBRAIN_PUBLIC_URL!).protocol !== "https:") {
    throw new Error("PROJECTBRAIN_PUBLIC_URL must use HTTPS when Entra login is configured in production.");
  }

  if (parsed.NODE_ENV === "production") {
    assertProductionDatabaseUrl(parsed.DATABASE_URL!);
    assertProductionSecret("PROJECTBRAIN_OWNER_PASSWORD", parsed.PROJECTBRAIN_OWNER_PASSWORD);
    assertProductionSecret("PROJECTBRAIN_AUTH_SECRET", parsed.PROJECTBRAIN_AUTH_SECRET);
    if (parsed.PROJECTBRAIN_GITEA_WEBHOOK_SECRET) assertProductionSecret("PROJECTBRAIN_GITEA_WEBHOOK_SECRET", parsed.PROJECTBRAIN_GITEA_WEBHOOK_SECRET);
    if (parsed.PROJECTBRAIN_HUB_SERVICE_TOKEN) assertProductionSecret("PROJECTBRAIN_HUB_SERVICE_TOKEN", parsed.PROJECTBRAIN_HUB_SERVICE_TOKEN);
    if (parsed.PROJECTBRAIN_APPOPS_MCP_TOKEN) assertProductionSecret("PROJECTBRAIN_APPOPS_MCP_TOKEN", parsed.PROJECTBRAIN_APPOPS_MCP_TOKEN);
    if (parsed.PROJECTBRAIN_ENTRA_CLIENT_SECRET) assertProductionSecret("PROJECTBRAIN_ENTRA_CLIENT_SECRET", parsed.PROJECTBRAIN_ENTRA_CLIENT_SECRET);
  }

  return parsed;
};
