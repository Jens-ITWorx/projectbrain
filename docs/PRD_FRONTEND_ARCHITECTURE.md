# ProjectBrain PRD & Frontend Architecture Specification v1.0

## Purpose

This document translates the ProjectBrain Master Specification into a build-ready frontend-first product requirements document.

Backend implementation is explicitly out of scope for this phase.

The goal is to design and implement a complete frontend blueprint with realistic mock data so that backend APIs can later be connected without redesigning the product.

---

## 1. Product Goal

ProjectBrain should allow a user to:

1. Create or import a software project.
2. Let AI analyze the project structure.
3. Review AI-proposed features, risks, rules, and knowledge.
4. Maintain a feature-first project map.
5. Track evidence, builds, regressions, and verification.
6. Generate context packs and prompts for AI development tools.
7. Preserve long-term project memory.

---

## 2. Primary User Personas

### 2.1 Solo Developer

Needs:

- Persistent memory across AI sessions
- Clear project map
- Fast prompt generation
- Build history
- Regression prevention

Primary screens:

- Workspace
- Features
- Checks
- Prompts

### 2.2 AI Power User

Needs:

- Context packs
- AI import review
- Prompt builder
- Do-not-break rules
- Build journal

Primary screens:

- Workspace
- Context Packs
- Prompts
- Builds
- Regressions

### 2.3 Technical Lead

Needs:

- Architecture map
- Verification
- Risk register
- Release center
- Relationship graph

Primary screens:

- Architecture
- Verification
- Risks
- Releases
- Insights

### 2.4 Product/Project Owner

Needs:

- Roadmap
- Feature status
- Release readiness
- Health domains
- Open blockers

Primary screens:

- Overview
- Roadmap
- Releases
- Features
- Insights

---

## 3. MVP Scope Lock

### MVP Must Include

- Projects page
- Project creation/import flows
- Workspace
- Feature Map
- Feature Detail
- Feature create/edit
- AI Checks overview
- AI Import Review
- Analysis Run Detail
- AI Suggestion Review Board
- Evidence Detail
- Knowledge Vault
- Memory Rules
- Do Not Break Rules
- Prompt Builder
- Context Packs
- Build Journal
- Regression Memory
- Search/Command Palette mock
- Attention Center mock

### MVP Can Mock

- AI analysis
- ZIP upload
- GitHub import
- Context export
- Prompt generation
- Snapshot comparison
- Verification campaigns

### MVP Must Not Include

- Real backend
- Real database
- Real AI calls
- Real GitHub OAuth
- Real ZIP parsing
- Real auth
- Teams/permissions
- Billing
- Realtime collaboration

---

## 4. Frontend Information Architecture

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

---

## 5. Route Specification

Routes:

- /projects
- /projects/new
- /projects/import
- /projects/:projectId/overview
- /projects/:projectId/workspace
- /projects/:projectId/features
- /projects/:projectId/features/:featureId
- /projects/:projectId/checks
- /projects/:projectId/checks/new
- /projects/:projectId/checks/:checkId
- /projects/:projectId/knowledge
- /projects/:projectId/memory
- /projects/:projectId/builds
- /projects/:projectId/regressions
- /projects/:projectId/roadmap
- /projects/:projectId/verification
- /projects/:projectId/prompts
- /projects/:projectId/context-packs
- /projects/:projectId/exports
- /projects/:projectId/tasks
- /projects/:projectId/bugs
- /projects/:projectId/decisions
- /projects/:projectId/settings

---

## 6. Central Mock Data Requirement

Create:

- src/types/projectBrain.ts
- src/data/mockProjectBrain.ts

All pages must use this central dataset.

No disconnected page-level mock data.

Use a realistic project such as WideFrog as the primary mock example.

---

## 7. Core Type Groups

Minimum type groups:

- Project
- ProjectDNA
- ProjectHealth
- ProjectSource
- ProjectImport
- ProjectTemplate
- FocusArea
- FeatureGroup
- Feature
- Bug
- Task
- Decision
- MemoryRule
- KnowledgeItem
- TechnicalDebtItem
- ResearchItem
- Experiment
- Risk
- BuildRun
- RegressionMemory
- VerificationCampaign
- RoadmapItem
- Release
- AnalysisRun
- AISuggestion
- CodeEvidence
- PromptTemplate
- ContextPack
- ActivityEvent
- NotificationItem
- Relationship

---

## 8. Screen Specifications

### 8.1 Projects Page

Purpose:

Manage portfolio projects.

Show:

- Project cards/list
- Project name
- Description
- Health
- Last analysis
- Feature count
- Open bugs
- Open suggestions
- Maturity stage

Actions:

- New Project
- Import Project
- Duplicate
- Archive

Empty state:

- “Create your first project”
- “Import a codebase”
- “Start from template”

---

### 8.2 Project Creation Wizard

Modes:

- Blank Project
- Guided Setup
- Import ZIP
- Import GitHub
- Import Documentation
- Import AI Chat / Build Summary
- Duplicate from Template

Guided setup steps:

1. Identity
2. Stack
3. Modules
4. Initial features
5. Memory rules
6. Review and create

---

### 8.3 AI Import Review

Purpose:

Review AI-detected project structure before project creation.

Sections:

- Detected Project Identity
- Detected Stack
- Detected Modules
- Detected Features
- Detected Bugs/Risks
- Suggested Memory Rules
- Suggested Knowledge Items
- Suggested Decisions
- Suggested Roadmap

Item actions:

- Accept
- Reject
- Edit
- Merge
- Convert

Final actions:

- Create project with accepted suggestions
- Save draft
- Cancel

---

### 8.4 Workspace

Purpose:

Daily working cockpit.

Show:

- Current focus
- Relevant features
- Active bugs
- Current tasks
- Latest AI findings
- Do-not-break rules
- Recent builds
- Suggested next actions
- Prompt/context actions

Primary actions:

- Generate Context Pack
- Generate Prompt
- Run Focused Analysis
- Create Task
- Open Feature Dossier

---

### 8.5 Feature Map

Purpose:

Main operational project map.

Show:

- Feature tree
- Modules/groups
- Feature status
- Verification state
- Confidence
- Evidence count
- Bug count
- Task count
- Dependencies
- Last checked

Filters:

- Status
- Module
- Priority
- Confidence
- Verification state
- Has bugs
- Has evidence
- AI uncertain
- Do-not-break

Actions:

- Create feature
- Create module
- Move feature
- Split feature
- Merge feature
- Generate prompt
- Generate context pack
- Create verification checklist

---

### 8.6 Feature Detail

Purpose:

Full feature dossier.

Tabs:

- Overview
- AI Analysis
- Evidence
- Linked Work
- Memory Rules
- Dependencies
- History
- Advanced

Actions:

- Edit
- Split
- Merge
- Create Bug
- Create Task
- Add Decision
- Add Rule
- Generate Prompt
- Generate Context Pack
- Verify Feature

---

### 8.7 AI Checks

Purpose:

Analyze project state and review AI findings.

Screens:

- Checks Overview
- New Analysis
- Analysis Run Detail
- Review Board

Review categories:

- Confirmed features
- New candidates
- Possible regressions
- Uncertain findings
- Removed/missing
- Missing tests
- Missing docs

Actions:

- Accept
- Reject
- Ignore
- Merge
- Create Feature
- Update Feature
- Convert to Bug
- Convert to Task
- Convert to Rule
- Convert to Decision

---

### 8.8 Evidence Detail

Purpose:

Explain why AI believes something.

Fields:

- File path
- Type
- Matched symbol
- Confidence
- Reason
- Last seen
- Still present
- Linked feature

---

### 8.9 Knowledge Vault

Purpose:

Long-term project understanding.

Categories:

- Architecture
- Lessons learned
- Historical context
- Integration notes
- Setup notes
- Known pitfalls
- AI notes

Actions:

- Create knowledge item
- Link to feature
- Convert to rule
- Include in context pack

---

### 8.10 Memory Rules

Purpose:

Store project rules and constraints.

Fields:

- Rule
- Scope
- Category
- Severity
- Linked features
- Include in prompts

Do-not-break rules must be visually distinct.

---

### 8.11 Prompt Builder

Purpose:

Generate build-ready prompts from project context.

Inputs:

- Goal
- Agent persona
- Selected features
- Related bugs
- Memory rules
- Decisions
- Evidence
- Regressions
- Do-not-break rules

Outputs:

- Prompt text
- Copy
- Save template
- Export markdown
- Export JSON

---

### 8.12 Context Packs

Purpose:

Generate target-specific project context.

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

Context Pack is more important than prompt.

---

### 8.13 Build Journal

Purpose:

Track AI/manual build attempts.

Fields:

- Agent
- Goal
- Files changed
- Result
- Validation
- Regressions
- Lessons learned

Actions:

- Import build summary
- Extract lessons
- Create bugs
- Create memory rules
- Generate follow-up prompt

---

### 8.14 Regression Memory

Purpose:

Prevent repeated mistakes.

Show:

- Known regressions
- Frequency
- Cause
- Prevention rule
- Linked builds/features

---

### 8.15 Insights

Purpose:

Show project intelligence.

Insights:

- Coverage gaps
- Verification gaps
- Stale memory
- Duplicate entities
- Conflict detection
- Technical debt trends
- Release blockers

---

## 9. Component Library

Reusable components:

- PageHeader
- StatusBadge
- ConfidenceBadge
- VerificationBadge
- HealthMeter
- HealthDomainCard
- FeatureTree
- FeatureCard
- EvidenceList
- EvidenceDrawer
- ReviewCard
- SuggestionCard
- ImportMethodCard
- Timeline
- ActivityTimeline
- FilterBar
- DetailDrawer
- ActionBar
- ContextSelector
- PromptPreview
- EmptyState
- AttentionItem
- RelationshipList
- TagList

---

## 10. Visual Design System

Style:

- Clean SaaS
- Professional
- Compact
- Calm
- Information-dense but readable
- Light-first
- Dark mode later

Inspired by:

- Linear clarity
- GitHub traceability
- Vercel polish
- Raycast speed
- Obsidian knowledge links

Avoid:

- Jira clone
- Notion clone
- Chatbot-first UI
- Giant dashboard cards
- Excessive gradients
- Toy-like AI visuals
- Generic demo data

---

## 11. State Architecture

Recommended frontend state domains:

- Portfolio state
- Active project state
- Workspace state
- Feature state
- Check/analysis state
- Knowledge state
- Prompt/context state
- UI state
- Filter/search state

Frontend-first mock state is acceptable.

---

## 12. UX Governance

Every screen must have:

1. Clear title
2. Short explanation
3. Primary action
4. Most important status
5. Details only when needed

Use progressive disclosure.

Advanced areas should not dominate primary navigation.

---

## 13. Acceptance Criteria

Frontend can be considered backend-ready when:

- All primary routes exist
- Project-aware navigation works
- Central mock data is used everywhere
- Feature Map is the heart of the product
- Workspace is the default working view
- AI findings are reviewable
- Project creation/import flows exist
- Context packs and prompt generation are mock-visible
- Evidence and traceability are visible
- Build/regression memory exists
- UI remains clean and not overwhelming
- Build/lint pass

---

## 14. Recommended Implementation Order

1. Types and central mock data
2. Project-aware routing
3. Layout/navigation
4. Projects and creation/import flows
5. Workspace
6. Feature Map
7. Feature Detail
8. AI Checks and Review Board
9. Evidence system
10. Knowledge and Memory
11. Prompt Builder and Context Packs
12. Build Journal and Regressions
13. Insights and Attention Center
14. Visual polish and consistency
15. Validation pass

---

## 15. Final Reminder

Do not overbuild the backend.

Do not start real AI integration.

First make the frontend explain the product clearly.

The frontend should prove the product.
