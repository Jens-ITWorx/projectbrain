"use client";

import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  CheckCircle2,
  ClipboardCopy,
  Download,
  Filter,
  Library,
  ListChecks,
  ShieldAlert,
  Sparkles,
  TerminalSquare,
} from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Textarea } from "@/components/ui";
import { PageHeader } from "@/components/ui/PageHeader";
import { ProjectRouteFallback } from "@/shared/components/ProjectRouteFallback";
import { useProject } from "@/shared/contexts/ProjectContext";
import {
  formatSkillsForCodexHandoff,
  getActiveProjectSkills,
  getBuiltInCodexSkills,
  getSkillCoverageSummary,
  recommendSkillsForProject,
} from "@/shared/lib/codexSkills";
import { getBuildLoopModuleExplanation } from "@/shared/lib/buildLoopWalkthrough";
import type { CodexSkill, SkillCategory } from "@/shared/lib/model";
import { showSuccess } from "@/utils/toast";

const downloadText = (filename: string, content: string) => {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

const skillToMarkdown = (skill: CodexSkill) => [
  `# ${skill.name}`,
  "",
  skill.description,
  "",
  `Category: ${skill.category}`,
  `Built in: ${skill.builtIn ? "yes" : "no"}`,
  "",
  "## Required context",
  ...skill.requiredContext.map((item) => `- ${item}`),
  "",
  "## Typical files",
  ...skill.typicalFiles.map((item) => `- ${item}`),
  "",
  "## Output artifacts",
  ...skill.outputArtifacts.map((item) => `- ${item}`),
  "",
  "## Validation commands",
  ...skill.validationCommands.map((item) => `- ${item}`),
  "",
  "## Prompt instructions",
  ...skill.promptInstructions.map((item) => `- ${item}`),
  "",
  "## Quality checklist",
  ...skill.qualityChecklist.map((item) => `- [ ] ${item}`),
  "",
  "## Risks",
  ...skill.riskNotes.map((item) => `- ${item}`),
].join("\n");

const SkillLibrary = () => {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const {
    findProjectById,
    setProjectSkillEnabled,
    applyRecommendedProjectSkills,
  } = useProject();
  const project = projectId ? findProjectById(projectId) : undefined;
  const catalog = useMemo(() => getBuiltInCodexSkills(), []);
  const activeSkills = useMemo(() => (project ? getActiveProjectSkills(project) : []), [project]);
  const activeIds = new Set(activeSkills.map((skill) => skill.id));
  const recommendations = useMemo(() => (project ? recommendSkillsForProject(project) : []), [project]);
  const recommendedIds = new Set(recommendations.map((item) => item.skillId));
  const coverage = project ? getSkillCoverageSummary(project, activeSkills) : undefined;
  const [category, setCategory] = useState<"all" | SkillCategory>("all");
  const [targetArea, setTargetArea] = useState("all");
  const [stack, setStack] = useState("all");
  const [selectedSkillId, setSelectedSkillId] = useState(catalog[0]?.id ?? "");

  if (!project || !projectId) return <ProjectRouteFallback projectId={projectId} />;

  const categories = Array.from(new Set(catalog.map((skill) => skill.category)));
  const targetAreas = Array.from(new Set(catalog.flatMap((skill) => skill.targetAreas))).sort();
  const stacks = Array.from(new Set(catalog.flatMap((skill) => skill.applicableStacks))).sort();
  const filteredSkills = catalog.filter((skill) => {
    const matchesCategory = category === "all" || skill.category === category;
    const matchesTarget = targetArea === "all" || skill.targetAreas.includes(targetArea);
    const matchesStack = stack === "all" || skill.applicableStacks.includes(stack);
    return matchesCategory && matchesTarget && matchesStack;
  });
  const selectedSkill = catalog.find((skill) => skill.id === selectedSkillId) ?? filteredSkills[0] ?? catalog[0];
  const skillBlock = formatSkillsForCodexHandoff(activeSkills);
  const moduleExplanation = getBuildLoopModuleExplanation("codex-skills");

  const copyText = async (content: string, message: string) => {
    try {
      await navigator.clipboard?.writeText(content);
      showSuccess(message);
    } catch {
      showSuccess("Prepared; clipboard unavailable");
    }
  };

  const toggleSkill = (skill: CodexSkill) => {
    setProjectSkillEnabled(project.id, skill.id, !activeIds.has(skill.id), activeIds.has(skill.id) ? "Disabled from Skill Library." : "Enabled from Skill Library.");
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Codex Skills"
        subtitle="Reusable build profiles for Repo Builder, Execution Center, Prompt Builder and project handoffs. Skills are not autonomous agents; they are reusable instructions, context requirements and quality gates."
        actions={
          <div className="flex flex-wrap justify-end gap-2">
            <Button size="sm" onClick={() => applyRecommendedProjectSkills(project.id)}>
              <Sparkles size={14} className="mr-2" />Apply recommended set
            </Button>
            <Button size="sm" variant="outline" onClick={() => copyText(skillBlock, "Active skill block copied")}>
              <ClipboardCopy size={14} className="mr-2" />Copy active skill block
            </Button>
            <Button size="sm" variant="outline" onClick={() => downloadText(`${project.id}-codex-skills.md`, skillBlock)}>
              <Download size={14} className="mr-2" />Download summary
            </Button>
          </div>
        }
      />

      <section className="grid gap-4 md:grid-cols-4">
        <Card className="border-l-4 border-l-primary">
          <CardHeader className="pb-2"><CardDescription>Active project skills</CardDescription></CardHeader>
          <CardContent className="text-3xl font-semibold">{activeSkills.length}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardDescription>Recommended gaps</CardDescription></CardHeader>
          <CardContent className="text-3xl font-semibold">{coverage?.missingRecommendedIds.length ?? 0}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardDescription>Validation commands</CardDescription></CardHeader>
          <CardContent className="text-3xl font-semibold">{coverage?.validationCommands.length ?? 0}</CardContent>
        </Card>
        <Card className={coverage?.hasQaSkill ? "border-emerald-200" : "border-amber-300 bg-amber-50/50"}>
          <CardHeader className="pb-2"><CardDescription>QA/QC coverage</CardDescription></CardHeader>
          <CardContent className="flex items-center gap-2 text-sm font-semibold">
            {coverage?.hasQaSkill ? <CheckCircle2 size={18} className="text-emerald-600" /> : <ShieldAlert size={18} className="text-amber-600" />}
            {coverage?.hasQaSkill ? "Skill active" : "Add qa-qc-review"}
          </CardContent>
        </Card>
      </section>

      <Card className="border-l-4 border-l-violet-500 bg-violet-50/40">
        <CardHeader>
          <CardTitle>{moduleExplanation.title}</CardTitle>
          <CardDescription>
            Use this when: {moduleExplanation.useWhen} Outputs: {moduleExplanation.outputs} Next step: {moduleExplanation.nextStep}
          </CardDescription>
        </CardHeader>
        {!activeSkills.length ? (
          <CardContent>
            <div className="flex flex-col gap-3 rounded-lg border border-dashed bg-background p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
              <p className="text-muted-foreground">No active skills yet. Apply the recommended set before creating delivery packages or Codex handoffs.</p>
              <Button size="sm" onClick={() => applyRecommendedProjectSkills(project.id)}>
                <Sparkles size={14} className="mr-2" />Apply recommended set
              </Button>
            </div>
          </CardContent>
        ) : null}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Filter size={18} /> Filters</CardTitle>
          <CardDescription>Filter the built-in catalog by category, target area or stack.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-3">
          <select value={category} onChange={(event) => setCategory(event.target.value as typeof category)} className="rounded-md border bg-background px-3 py-2 text-sm">
            <option value="all">All categories</option>
            {categories.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          <select value={targetArea} onChange={(event) => setTargetArea(event.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm">
            <option value="all">All target areas</option>
            {targetAreas.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          <select value={stack} onChange={(event) => setStack(event.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm">
            <option value="all">All stacks</option>
            {stacks.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_430px]">
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold">Built-in skills</h2>
              <p className="text-sm text-muted-foreground">Recommended skills are highlighted. Active skills guide prompts, repo packages and execution briefs.</p>
            </div>
            <Badge variant="outline">{filteredSkills.length} shown / {catalog.length} total</Badge>
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            {filteredSkills.map((skill) => {
              const active = activeIds.has(skill.id);
              const recommended = recommendedIds.has(skill.id);
              return (
                <button
                  key={skill.id}
                  type="button"
                  onClick={() => setSelectedSkillId(skill.id)}
                  className={`rounded-xl border bg-card p-4 text-left transition hover:border-primary/50 ${selectedSkill?.id === skill.id ? "border-primary" : ""}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">{skill.name}</p>
                      <p className="mt-1 line-clamp-2 text-sm leading-6 text-muted-foreground">{skill.description}</p>
                    </div>
                    <div className="flex flex-wrap justify-end gap-1">
                      {active ? <Badge>Active</Badge> : <Badge variant="outline">Inactive</Badge>}
                      {recommended ? <Badge variant="secondary">Recommended</Badge> : null}
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1">
                    <Badge variant="outline">{skill.category}</Badge>
                    {skill.tags.slice(0, 3).map((tag) => <Badge key={tag} variant="secondary">{tag}</Badge>)}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Library size={18} /> Skill detail</CardTitle>
            <CardDescription>{selectedSkill?.id}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {selectedSkill ? (
              <>
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-lg font-semibold">{selectedSkill.name}</h2>
                    <Button size="sm" variant={activeIds.has(selectedSkill.id) ? "outline" : "default"} onClick={() => toggleSkill(selectedSkill)}>
                      {activeIds.has(selectedSkill.id) ? "Deactivate" : "Activate"}
                    </Button>
                  </div>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">{selectedSkill.description}</p>
                </div>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div className="rounded-md border p-2"><p className="text-xs text-muted-foreground">Category</p><p>{selectedSkill.category}</p></div>
                  <div className="rounded-md border p-2"><p className="text-xs text-muted-foreground">Default</p><p>{selectedSkill.enabledByDefault ? "enabled" : "manual"}</p></div>
                  <div className="rounded-md border p-2"><p className="text-xs text-muted-foreground">Context</p><p>{selectedSkill.requiredContext.length}</p></div>
                  <div className="rounded-md border p-2"><p className="text-xs text-muted-foreground">Commands</p><p>{selectedSkill.validationCommands.length}</p></div>
                </div>
                <div className="space-y-3 text-sm">
                  <div>
                    <p className="font-semibold">Where used</p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {selectedSkill.targetAreas.map((item) => <Badge key={item} variant="outline">{item}</Badge>)}
                    </div>
                  </div>
                  <div>
                    <p className="font-semibold">Required context</p>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">{selectedSkill.requiredContext.map((item) => <li key={item}>{item}</li>)}</ul>
                  </div>
                  <div>
                    <p className="font-semibold">Typical files</p>
                    <div className="mt-2 flex flex-wrap gap-1">{selectedSkill.typicalFiles.map((item) => <Badge key={item} variant="secondary" className="font-mono text-[10px]">{item}</Badge>)}</div>
                  </div>
                  <div>
                    <p className="font-semibold">Validation commands</p>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">{selectedSkill.validationCommands.map((item) => <li key={item}><code>{item}</code></li>)}</ul>
                  </div>
                  <div>
                    <p className="font-semibold">Quality checklist</p>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">{selectedSkill.qualityChecklist.map((item) => <li key={item}>{item}</li>)}</ul>
                  </div>
                  <div>
                    <p className="font-semibold">Risks</p>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">{selectedSkill.riskNotes.map((item) => <li key={item}>{item}</li>)}</ul>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => copyText(skillToMarkdown(selectedSkill), "Skill prompt block copied")}>
                    <TerminalSquare size={14} className="mr-2" />Copy block
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => downloadText(`${selectedSkill.id}.md`, skillToMarkdown(selectedSkill))}>
                    <Download size={14} className="mr-2" />Download
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/repo-builder`)}>
                    <ListChecks size={14} className="mr-2" />Use in Repo Builder
                  </Button>
                </div>
                <Textarea readOnly value={skillToMarkdown(selectedSkill)} className="min-h-64 font-mono text-xs" />
              </>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default SkillLibrary;
