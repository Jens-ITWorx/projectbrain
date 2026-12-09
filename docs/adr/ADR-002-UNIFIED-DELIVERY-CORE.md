# ADR-002: Unified delivery core

Status: accepted  
Date: 2026-08-25

## Decision

ProjectBrain uses one persisted delivery lifecycle for browser and MCP repository work:

`draft → awaiting_approval → approved → executing → validating → pull_request_open → merged → verified → released`

Exceptional terminal states are `failed`, `cancelled` and `superseded`; `blocked` is recoverable. Opening a pull request is not completion.

Every repository mutation must belong to an approved `DeliveryPlan` and its `DeliveryRun`. File creates, updates, deletes and renames are recorded as `DeliveryFileChange` rows with available before/after/commit SHAs. Validation is tied to the exact branch head. Repository calls are represented by a durable `ExternalOperation` before execution and emit transactional outbox events.

## Repository topology

A project may link multiple Gitea repositories. Each link has a role and one link is primary. Existing singular APIs resolve the primary repository for compatibility; new code should use the repository collection and store the selected repository link on the delivery run.

## Truth and context

The context resolver includes approved knowledge, documentation and memory as project truth. Pending review items are returned separately as candidates. Calls are focused, paginated and character-budgeted; full unbounded module dumps are not the default context path.

## Compatibility

Legacy ChatGPT feature deliveries are backfilled from initiatives. Legacy `completed` deliveries that only contain an opened PR become `pull_request_open`. The MCP tool name `complete_feature_delivery` remains as a compatibility alias but its behavior and response explicitly mean “open pull request”.

## Consequences

- The browser Workbench and ChatGPT MCP enforce the same approval, branch, Actions and PR rules.
- A merge reconciler advances PR state; delivery verification remains a separate explicit step.
- Real-mode frontend commands may no longer silently mutate browser-only state. Unsupported local-only mutations fail visibly until a database-backed module command exists.
