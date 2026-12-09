# ADR-0013: Branch-neutral delivery with a protected default branch

## Status

Accepted — 2026-08-27; supersedes the namespace restriction in ADR-0012.

## Decision

ProjectBrain accepts any syntactically valid Git branch for delivery and
Workbench operations, including existing branches created outside ChatGPT.
The repository's actual default branch remains an absolute write boundary:
changes happen on a non-default branch and terminate in a pull request.

Traversal-like refs, duplicate separators, `.lock` suffixes, unsafe paths,
secret-like files, oversized content and stale file SHAs remain rejected.
Exact-head validation and owner approval remain mandatory where the delivery
flow requires them.

## Rationale

The former `chatgpt/*`/`projectbrain/*` namespace did not add protection beyond
the existing default-branch, SHA and pull-request gates, but it prevented
ProjectBrain from continuing legitimate branches created by people, CI or
other agents.
