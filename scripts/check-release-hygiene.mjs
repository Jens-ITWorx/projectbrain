#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const failures = [];
const warnings = [];
const ignoredArtifacts = [];
const showLocalArtifacts =
  process.env.PROJECTBRAIN_AUDIT_VERBOSE_LOCAL_ARTIFACTS === '1';

const gitLines = (args) => {
  try {
    return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
};

const isTracked = (path) => gitLines(['ls-files', '--', path]).length > 0;
const isIgnored = (path) => gitLines(['check-ignore', '--', path]).length > 0;
const reportArtifact = (path, kind = 'path') => {
  const absolute = join(root, path);
  if (!existsSync(absolute)) return;
  if (isTracked(path)) {
    failures.push(`Forbidden tracked release artifact/${kind} exists: ${path}`);
  } else if (isIgnored(path)) {
    ignoredArtifacts.push(`Ignored local artifact/${kind} present but not release-blocking: ${path}`);
  } else {
    failures.push(`Forbidden unignored release artifact/${kind} exists: ${path}`);
  }
};

const forbiddenPaths = [
  'node_modules',
  'backend/node_modules',
  'dist',
  'backend/dist',
  'checkpoints',
  'src/App.css',
  'src/globals.css',
];

for (const path of forbiddenPaths) {
  reportArtifact(path);
}

const forbiddenFilePatterns = [/^vite-.*\.log$/, /\.zip$/i, /\.log$/i];
const rootFiles = existsSync(root) ? readdirSync(root) : [];
for (const file of rootFiles) {
  if (forbiddenFilePatterns.some((pattern) => pattern.test(file))) {
    reportArtifact(file, 'file');
  }
}

const textFilesToScan = [
  'package.json',
  'vite.config.ts',
  'index.html',
  'README.md',
  'backend/README.md',
];
const forbiddenText = [/componentTagger/i, /component-tagger/i];
for (const path of textFilesToScan) {
  const absolute = join(root, path);
  if (!existsSync(absolute)) {
    warnings.push(`Expected scan file missing: ${path}`);
    continue;
  }
  const content = readFileSync(absolute, 'utf8');
  for (const pattern of forbiddenText) {
    if (pattern.test(content)) {
      failures.push(`Forbidden branding/tooling text ${pattern} found in ${path}`);
    }
  }
}

const expectedFiles = [
  '.env.example',
  'backend/.env.example',
  'Dockerfile.frontend',
  'backend/Dockerfile',
  'docker-compose.yml',
  'docker-compose.dev.yml',
  'docker-compose.release.yml',
  'scripts/stage-release-oci.sh',
  'docs/PROJECTBRAIN_DOCUMENTATION_INDEX.md',
  'docs/PROJECTBRAIN_OPERATOR_RELEASE_GUIDE.md',
  'docs/FULL_VERSION_ROADMAP.md',
  'docs/VERTICAL_SLICE_CORE_FLOW_PLAN.md',
  'public/site.webmanifest',
  'public/favicon.svg',
  'public/favicon.ico',
];
for (const path of expectedFiles) {
  if (!existsSync(join(root, path))) {
    warnings.push(`Expected project hygiene file missing: ${path}`);
  }
}

// Source hygiene is runnerless. Artifact/scanner/deployment acceptance is a
// separate exact-release gate, not inferred from strings in a workflow file.
const workflowDirectory = join(root, '.gitea/workflows');
if (existsSync(workflowDirectory) && readdirSync(workflowDirectory).some((name) => /\.ya?ml$/i.test(name))) {
  failures.push('Obsolete source Actions workflows remain; runnerless validation must not dispatch jobs.');
}
for (const path of ['docs/RUNNERLESS_DELIVERY.md', 'config/gitea-merge-policies.phoenix.json']) {
  if (!existsSync(join(root, path))) failures.push(`Runnerless delivery contract missing: ${path}`);
}
const staging = readFileSync(join(root, 'scripts/stage-release-oci.sh'), 'utf8');
for (const marker of ['archive-sha256.txt', 'sha256sum', 'Digest mismatch', '--pull never', '--no-build']) {
  if (!staging.includes(marker)) failures.push(`Immutable staging guard missing: ${marker}`);
}
console.log('Artifact/image/security/deployment qualification: NOT_RUN by this source hygiene check.');

const maxLargeFileBytes = 5 * 1024 * 1024;
const ignoredDirs = new Set(['.git', 'node_modules', 'backend/node_modules']);
function walk(dir) {
  for (const entry of readdirSync(dir)) {
    const absolute = join(dir, entry);
    const rel = relative(root, absolute).replaceAll('\\\\', '/');
    if (ignoredDirs.has(rel) || ignoredDirs.has(entry)) continue;
    const stat = statSync(absolute);
    if (stat.isDirectory()) {
      walk(absolute);
    } else if (stat.size > maxLargeFileBytes) {
      warnings.push(`Large file in source tree (${Math.round(stat.size / 1024 / 1024)}MB): ${rel}`);
    }
  }
}
walk(root);

console.log('ProjectBrain release hygiene check');
console.log('====================================');
if (ignoredArtifacts.length) {
  if (showLocalArtifacts) {
    console.log('\nLocal ignored artifacts:');
    for (const artifact of ignoredArtifacts) console.log(`- ${artifact}`);
  }
}
if (warnings.length) {
  console.log('\nWarnings:');
  for (const warning of warnings) console.log(`- ${warning}`);
}
if (failures.length) {
  console.log('\nFailures:');
  for (const failure of failures) console.log(`- ${failure}`);
  process.exit(1);
}
console.log('\nPASS: no blocking release hygiene issues found.');
