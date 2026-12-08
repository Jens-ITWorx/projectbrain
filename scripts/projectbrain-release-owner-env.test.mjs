import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { loadEnv } from "../backend/dist/config/env.js";

test("generated isolated drill environment passes the real production environment parser", () => {
  const modulePath = fileURLToPath(new URL("./projectbrain-release-owner.py", import.meta.url));
  const result = spawnSync(process.platform === "win32" ? "python" : "python3", ["-B", "-c", `
import importlib.util, json, sys
spec = importlib.util.spec_from_file_location('owner', sys.argv[1])
owner = importlib.util.module_from_spec(spec)
spec.loader.exec_module(owner)
snapshot = {'Config': {'Env': ['PROJECTBRAIN_APPOPS_MCP_TOKEN=must-not-be-inherited'], 'Cmd': ['sh', '/usr/local/bin/projectbrain-unraid-entrypoint.sh']}}
config = owner.drill_config(snapshot, 'sha256:' + 'a' * 64, '/isolated/drill')
print(json.dumps(dict(item.split('=', 1) for item in config['Env'])))
`, modulePath], { encoding: "utf8", shell: false });
  assert.equal(result.status, 0, "Drill environment generation failed");
  const input = JSON.parse(result.stdout);
  // The actual single-container entrypoint supplies DATABASE_URL at startup.
  input.DATABASE_URL = `postgresql://${input.POSTGRES_USER}:${input.POSTGRES_PASSWORD}@127.0.0.1:5432/${input.POSTGRES_DB}?schema=public`;
  const parsed = loadEnv(input);
  assert.equal(parsed.NODE_ENV, "production");
  assert.equal(parsed.PROJECTBRAIN_DATA_SOURCE, "database");
  assert.match(parsed.PROJECTBRAIN_OWNER_USERNAME, /^release-drill-[0-9a-f]{16}$/);
  assert.equal(parsed.PROJECTBRAIN_APPOPS_MCP_TOKEN, undefined);
  assert.equal(parsed.PROJECTBRAIN_GITEA_TOKEN, undefined);
  assert.equal(parsed.PROJECTBRAIN_ENTRA_CLIENT_SECRET, undefined);
});
