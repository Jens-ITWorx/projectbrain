# ProjectBrain Master Specification v1.1
## AI-Native Project Operating System

---

## 1. Executive Summary

ProjectBrain is an AI-native Project Operating System designed to become the persistent memory, operational center, knowledge vault, verification engine, and context generator for software projects.

ProjectBrain is not a Jira clone, Notion clone, Confluence clone, generic dashboard, or prompt library.

Its purpose is to help humans and AI systems understand, continue, improve, verify, and maintain software projects without losing context.

---

## 2. Core Problem

AI-assisted development often suffers from:

- Lost project context
- Repeated mistakes
- Duplicate solutions
- Forgotten architectural decisions
- Missing documentation
- No persistent memory between AI sessions
- Weak traceability
- Poor project continuity
- Unclear feature state
- No reliable link between code, intent, decisions, and verification

ProjectBrain solves this by storing the living truth of a project in a structured, AI-usable way.

---

## 3. Core Philosophy

ProjectBrain stores:

- What exists
- Why it exists
- How it works
- What is broken
- What was tried
- What should never break
- What AI needs to know
- What humans have verified

The platform is designed around long-term project continuity.

---

## 4. Foundational Principles

### 4.1 Everything Must Be Traceable

Every item must answer:

- Where did this come from?
- Why does it exist?
- Who or what created it?
- What evidence supports it?
- When was it last checked?
- Has a human approved it?

### 4.2 Human Approval Required

AI may:

- Suggest
- Analyze
- Infer
- Summarize
- Compare
- Detect conflicts
- Detect gaps
- Generate context
- Generate prompts

AI may not silently alter project truth.

### 4.3 Features Are Operational Truth

Features are the main operational entities of the system.

Bugs, tasks, evidence, verification, AI findings, prompts, decisions and memory rules are linked to features.

### 4.4 Knowledge Is Long-Term Memory

Features describe functionality.

Knowledge explains understanding.

### 4.5 Context First, Prompt Second

ProjectBrain's most valuable output is not a prompt.

Its most valuable output is high-quality project context.

Prompts are generated from context.

### 4.6 Progressive Disclosure

The platform may be powerful internally.

The user experience must remain calm, focused and understandable.

---

## 5. Truth Hierarchy

When information conflicts, ProjectBrain resolves truth using the following order:

1. Human Verified Truth
2. Human Created Truth
3. Verified Evidence
4. AI Inferred Truth
5. AI Suggested Truth

Example:

AI suggestion:

> Settings should become a standalone page.

Human verified rule:

> Settings must remain a drawer.

Result:

> Human verified rule wins.

---

## 6. Final Product Positioning

ProjectBrain is not:

- Jira
- Notion
- Confluence
- GitHub Projects
- Documentation software
- A prompt library
- A chatbot

ProjectBrain is:

> An AI-native Project Operating System.

Success is measured by:

- Less context loss
- Fewer repeated mistakes
- Faster onboarding of AI agents
- Better architectural consistency
- Better decision traceability
- Higher verification coverage
- Stronger project memory
- Better context generation
- Better long-term maintainability

---

## 7. Final Architecture

```text
Portfolio
├── Projects
├── Shared Knowledge
├── Shared Templates
├── Shared Prompt Packs
└── Shared Memory

Project
├── DNA
├── Workspace
├── Focus Areas
├── Features
├── Architecture
├── Knowledge
├── Decisions
├── Memory
├── Technical Debt
├── Research
├── Experiments
├── Risks
├── Builds
├── Regressions
├── Verification
├── Roadmap
├── Releases
├── Analysis
├── Intelligence
├── Evidence
├── Prompts
├── Context Packs
├── Exports
├── Relationships
├── Activity
├── Notifications
└── Archive
```

---

## 8. Project DNA

Every project contains a permanent DNA profile.

Fields:

- Vision
- Goals
- Non-goals
- Target audience
- Product principles
- Technical principles
- UX principles
- Success metrics
- Maturity stage

Project DNA must be included in all context packs.

---

## 9. Universal Entity System

Everything is an entity.

Entity types:

- Feature
- Bug
- Task
- Decision
- Memory Rule
- Knowledge Item
- Research Item
- Experiment
- Risk
- Build
- Regression
- Verification
- Release
- Prompt
- Evidence
- Context Pack
- Snapshot
- Resource
- Glossary Term

Common fields:

- ID
- Title
- Description
- Status
- Tags
- Relationships
- Created date
- Updated date
- Created by
- Source
- Archived state
- Activity history
- AI provenance
- Human approval state

---

## 10. Workspace

Workspace is the primary daily working screen.

It answers:

- What am I currently working on?
- What is broken?
- What is important?
- What does AI need to know?
- Which prompt or context pack should I generate?

Workspace contains:

- Current focus
- Related features
- Related bugs
- Related tasks
- Related decisions
- Related memory rules
- Related risks
- Related regressions
- Latest AI findings
- Context actions

Workspace is the default project landing page.

---

## 11. Focus Areas

A Focus Area groups everything related to a specific topic.

Example: Queue System

Contains:

- Features
- Bugs
- Tasks
- Decisions
- Memory Rules
- Risks
- Builds
- Regressions
- Prompts
- Context Packs
- Evidence
- Verification items

Focus Areas allow users to work in context rather than jumping between unrelated screens.

---

## 12. Feature System

Feature statuses:

- Idea
- Planned
- In Progress
- Implemented
- Partially Working
- Working
- Broken
- Removed

Verification states:

- Declared
- Detected
- Implemented
- Partially Working
- Verified
- Production Proven
- Broken

Feature structure:

- Name
- Module/group
- Description
- Expected behavior
- Status
- Priority
- Verification state
- Evidence
- Bugs
- Tasks
- Decisions
- Dependencies
- Memory rules
- Risks
- Technical debt
- History

Expected behavior must be separate from description.

AI can only check code properly if the intended behavior is explicit.

---

## 13. Feature Map

Feature Map is the heart of ProjectBrain.

It shows:

- Feature groups/modules
- Features/subfeatures
- Status
- Priority
- AI confidence
- Verification state
- Code evidence count
- Bugs count
- Tasks count
- Dependencies
- Last checked
- Do-not-break status

Actions:

- Create feature
- Create module
- Edit feature
- Move feature
- Split feature
- Merge features
- Mark status
- Ask AI to enrich
- Generate prompt for selection
- Generate context pack
- Create verification checklist

Feature Map must feel like a living project map, not a generic table.

---

## 14. Feature Detail

Feature Detail is a full feature dossier.

Sections:

1. Overview
2. AI Analysis
3. Code Evidence
4. Linked Work
5. Memory Rules
6. Dependencies
7. History
8. Advanced

Actions:

- Edit feature
- Split feature
- Merge feature
- Create bug
- Create task
- Add decision
- Add memory rule
- Generate prompt
- Generate context pack
- Mark working
- Mark broken
- Verify feature

---

## 15. Project Creation

Supported methods:

1. Blank Project
2. Guided Setup Wizard
3. Import Codebase ZIP
4. Import GitHub Repository
5. Import Documentation
6. Import AI Chat / Build Summary
7. Duplicate from Template

Templates:

- Web SaaS
- Browser Extension
- Mobile App
- Self-hosted Tool
- AI Agent
- Game
- Portfolio Project

---

## 16. AI Import Review

When a project is imported, AI can detect:

- Project identity
- Stack
- Modules
- Features
- Bugs
- Risks
- Memory rules
- Decisions
- Knowledge items
- Roadmap items
- Do-not-break rules

All findings must be reviewable.

Actions:

- Accept
- Reject
- Edit
- Merge
- Convert to feature
- Convert to bug
- Convert to task
- Convert to decision
- Convert to memory rule
- Save as draft

---

## 17. AI Checks and Analysis Runs

Checks area includes:

- Checks Overview
- New Analysis
- Analysis Run Detail
- AI Suggestion Review Board

Review categories:

- Confirmed features
- New feature candidates
- Possible regressions
- Uncertain findings
- Removed/missing features
- Missing tests
- Missing documentation

Each AI suggestion must show:

- What AI thinks
- Why
- Evidence
- Confidence
- Affected feature
- Proposed action

---

## 18. Evidence System

Evidence types:

- File
- Component
- Function
- Route
- API endpoint
- Test
- Documentation
- Config
- Dependency

Evidence fields:

- File path
- Evidence type
- Matched symbol/component/function/route
- Confidence
- Reason
- Analysis run
- Last seen
- Still present
- Linked feature

Evidence must explain why it supports a conclusion.

---

## 19. Knowledge Vault

Knowledge categories:

- Architecture
- Decisions
- Lessons Learned
- Gotchas
- Known Pitfalls
- AI Notes
- Historical Context
- Setup Notes
- Integration Notes

Each knowledge item contains:

- Title
- Type
- Content
- Linked features
- Linked decisions
- Source
- Confidence
- Created from human / AI / import / build
- Last updated

---

## 20. Memory Rules

Memory rules need scope.

Fields:

- Rule
- Scope: global project / module / feature / prompt only
- Category: UX / Technical / Architecture / Do Not Break / Naming / Workflow / Security
- Severity: info / important / critical / do not break
- Linked features
- Source
- Include in prompts yes/no

---

## 21. Do Not Break Rules

Examples:

- YouTube uses yt-dlp, not DRM flow.
- Settings must remain a drawer.
- VTM GO detection must not regress.
- MKV playback must remain supported.
- Queue persistence must remain functional.

Do-not-break rules must be automatically included in context packs and relevant prompts.

---

## 22. Build Journal

BuildRun fields:

- Build number
- Agent/tool: Codex, Claude, GPT, Cursor, manual
- Goal
- Prompt used
- Files changed
- Result
- Validation result
- Regressions introduced
- Lessons learned
- Linked features
- Linked bugs
- Linked decisions
- Created memory rules

Actions:

- Add build entry
- Import build summary
- Extract lessons with AI
- Create bugs from regressions
- Create memory rules from lessons
- Generate follow-up prompt

---

## 23. Regression Memory

Regression fields:

- Title
- Description
- Affected features
- First seen
- Times occurred
- Typical cause
- Detection hints
- Prevention rule
- Linked build runs
- Status

Actions:

- Create regression memory
- Link to feature
- Convert to do-not-break rule
- Include in future prompts

---

## 24. Architecture Map

Architecture is separate from features.

Sections:

- Frontend
- Backend
- Services
- APIs
- Integrations
- Storage
- External dependencies
- Deployment

AI can use Architecture Map for impact analysis.

---

## 25. Technical Debt Register

Technical debt is separate from bugs.

Fields:

- Title
- Reason
- Impact
- Priority
- Affected features
- Suggested fix
- Risk if ignored

---

## 26. Research Hub

Research fields:

- Question
- Hypothesis
- Findings
- Sources
- Outcome
- Linked features
- Status

Use Research for unknowns, investigations and technical exploration.

---

## 27. Experiment Tracker

Experiment fields:

- Title
- Goal
- Method
- Result
- Conclusion
- Linked build
- Linked feature
- Avoid repeating yes/no

Experiments prevent AI from repeating failed approaches.

---

## 28. Risk Register

Risk fields:

- Title
- Likelihood
- Impact
- Mitigation
- Owner
- Affected features/releases
- Status

Risks are not bugs. They are potential future problems.

---

## 29. Roadmap

Roadmap sections:

- Now
- Next
- Later
- Ideas
- Blocked

AI suggestions can include:

- Next logical features
- Missing features
- Cleanup candidates
- Documentation gaps
- Testing gaps

---

## 30. Verification

Verification supports:

- Verification campaigns
- Release checklists
- Feature verification checklist
- Manual verification status
- AI-suggested verification steps

Campaign example:

> Pre-release WideFrog UI verification

Checklist:

- Queue visible
- Settings drawer opens correctly
- Terminal drawer does not overlay content
- MKV playback works
- VTM GO still works

---

## 31. Release Center

Release fields:

- Version
- Target date
- Included features
- Known issues
- Verification status
- Release notes
- Blockers

---

## 32. Project Intelligence

ProjectBrain should generate insights.

Categories:

- Coverage
- Risk
- Memory
- Architecture
- Roadmap
- Verification
- Technical debt
- Duplicate detection
- Conflict detection

Examples:

- Feature without evidence
- Feature without verification
- Memory rule never referenced
- Architecture becoming too coupled
- Possible duplicate features detected

---

## 33. Project Health Domains

Health domains:

- Features
- Architecture
- Documentation
- Verification
- Memory
- Technical Debt
- Risks
- Release Readiness

Overall health is a weighted aggregate, not a single arbitrary score.

---

## 34. Context Packs

Context Packs are the primary export mechanism.

Principle:

> Context first. Prompt second.

Targets:

- Codex
- Claude
- GPT
- Gemini
- Cursor
- Local LLM
- Markdown
- JSON
- MCP-ready

Context pack contents:

- Project DNA
- Current focus
- Relevant features
- Open bugs
- Tasks
- Decisions
- Memory rules
- Do-not-break rules
- Risks
- Regressions
- Architecture notes
- Build history
- Verification status
- Known constraints

---

## 35. Prompt Builder

Prompt goals:

- Build feature
- Fix bug
- UI polish
- Refactor
- Analyze codebase
- Write tests
- Release review
- Generate documentation
- Import build summary
- Verify feature

Agent personas:

- Developer
- Architect
- UX Designer
- QA Engineer
- Security Reviewer
- DevOps Engineer
- Refactoring Specialist
- Technical Writer
- Product Owner
- Performance Engineer

Prompt output:

- Generated prompt
- Copy prompt
- Save template
- Export markdown
- Export JSON
- Generate project snapshot

---

## 36. Exports

Export options:

- Codex context
- Claude context
- GPT context
- Cursor context
- Gemini context
- Markdown
- JSON
- MCP-ready context
- Project snapshot
- Feature map
- Do-not-break list
- Build history
- Roadmap

---

## 37. Snapshots

Snapshot support:

- Create snapshot
- Compare snapshots
- Export snapshot

Snapshot comparison includes:

- Added features
- Removed features
- New risks
- New regressions
- Memory changes
- Decision changes
- Architecture changes
- Verification changes

---

## 38. Relationship Graph

Show relationships between entities.

Examples:

- Feature depends on another feature
- Feature protected by memory rule
- Bug affects feature
- Build introduced regression
- Decision explains architecture
- Risk affects release

---

## 39. Activity Timeline

Events:

- Project created
- Import started
- AI suggestion accepted
- Feature created
- Feature split
- Feature merged
- Bug linked
- Decision added
- Memory rule added
- Analysis run completed
- Build journal added
- Regression detected
- Prompt generated
- Snapshot exported

---

## 40. Search First Architecture

Global command palette should search:

- Projects
- Features
- Bugs
- Tasks
- Decisions
- Knowledge
- Memory rules
- Evidence
- Builds
- Risks
- Research
- Prompts
- Releases
- Snapshots

---

## 41. Attention Center

Attention Center contains:

- Pending AI suggestions
- Regressions
- Release blockers
- Missing evidence
- Verification overdue
- Stale memory
- Conflicts
- Duplicate candidates
- Context pack outdated

---

## 42. AI Trust System

Every AI conclusion must show:

- Confidence
- Evidence strength
- Verification level
- Human approval state
- Source reliability
- Last checked
- AI/tool source
- Original prompt if available

Never show an AI conclusion without reason, evidence and approval state.

---

## 43. AI Conflict Detection

Detect:

- Memory rule conflicts with feature proposal
- Decision conflicts with architecture
- Duplicate feature detected
- Prompt request violates do-not-break rule
- Conflicting AI findings

---

## 44. Coverage Detection

Detect:

- Feature has no evidence
- Feature has no docs
- Feature has no tests
- Feature has no verification
- Feature has no owner
- Memory rule has no scope
- Decision has no linked feature
- Build has no validation
- Release has blockers

---

## 45. Resource Hub

Resources:

- Repositories
- Documentation links
- API references
- Screenshots
- Design files
- Videos
- External notes

---

## 46. Glossary

Glossary defines project-specific terms so humans and AI use consistent language.

---

## 47. Stakeholders

Stakeholder/persona examples:

- End user
- Admin
- Developer
- AI agent
- Tester
- Maintainer

---

## 48. Portfolio Layer

Portfolio supports:

- All projects
- Shared templates
- Shared prompt packs
- Shared knowledge
- Shared memory rules
- Archived projects

Do not overbuild this in v1, but include model and navigation concept.

---

## 49. UX Governance

The biggest risk is not missing functionality.

The biggest risk is overwhelming the user.

Core UX rule:

> Expose complexity progressively.

Primary navigation:

- Projects
- Workspace
- Features
- Checks
- Prompts
- Knowledge
- More

More contains:

- Architecture
- Memory
- Builds
- Regressions
- Roadmap
- Verification
- Research
- Experiments
- Risks
- Releases
- Exports
- Settings

UI modes:

1. Simple Mode
2. Advanced Mode
3. Expert Mode

The user should be able to keep the UI simple while the underlying model stays powerful.

---

## 50. Out of Scope for v1

Do not build yet:

- Billing
- Marketplace
- Full teams/permissions
- Realtime collaborative editing
- Sprint planning
- Story points
- Time tracking
- Chat platform
- Complex Jira workflows

---

## 51. Final Product Goal

ProjectBrain should feel like:

- Linear clarity
- GitHub traceability
- Vercel polish
- Raycast speed
- Obsidian-like knowledge links

The ultimate objective:

> Build a persistent project memory system that allows humans and AI to continue software projects without losing context, repeating mistakes, or rediscovering knowledge.
