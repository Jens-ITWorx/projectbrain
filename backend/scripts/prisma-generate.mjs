#!/usr/bin/env node
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const prismaCli = require.resolve("prisma/build/index.js");

const child = spawn(process.execPath, [prismaCli, "generate", "--schema", "prisma/schema.prisma"], {
  stdio: ["ignore", "pipe", "pipe"],
  env: {
    ...process.env,
    PRISMA_HIDE_UPDATE_MESSAGE: "true",
  },
});

const writeFiltered = (stream, chunk) => {
  const lines = chunk
    .toString()
    .split(/\r?\n/)
    .filter((line) => {
      const trimmed = line.trim();
      return (
        trimmed &&
        !trimmed.startsWith("Tip:") &&
        !trimmed.startsWith("Help us improve the Prisma ORM") &&
        !trimmed.includes("https://pris.ly/orm/survey/")
      );
    });

  if (lines.length) stream.write(`${lines.join("\n")}\n`);
};

child.stdout?.on("data", (chunk) => writeFiltered(process.stdout, chunk));
child.stderr?.on("data", (chunk) => writeFiltered(process.stderr, chunk));

child.on("error", (error) => {
  console.error(`Failed to start Prisma: ${error.message}`);
  process.exit(1);
});

child.on("close", (code) => {
  process.exit(code ?? 1);
});
