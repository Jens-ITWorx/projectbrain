import type { ReleaseArchiveRecord } from "@/shared/lib/model";
import type { ReleaseCenterQualityScore } from "@/shared/lib/releaseCenterQuality";
import type { ReleaseRcGoNoGoSummary } from "@/shared/lib/releaseRcGoNoGo";

export type ReleaseReadinessProofFreshnessStatus = "current" | "stale" | "review";

export type ReleaseReadinessProofFreshness = {
  isReadinessProof: boolean;
  status: ReleaseReadinessProofFreshnessStatus;
  label: string;
  summary: string;
  actionLabel: string;
  actionSummary: string;
  reasons: string[];
  storedQualityScore?: number;
  storedQualityMaxScore?: number;
  storedQualityPercentage?: number;
};

export type ReleaseReadinessProofCurrentState = {
  rcGoNoGo: ReleaseRcGoNoGoSummary;
  qualityScore: ReleaseCenterQualityScore;
  evidenceRecordIds: string[];
};

const parseStoredQuality = (markdown: string) => {
  const match = markdown.match(/- Score: (\d+)\/(\d+) \((\d+)%\)/);
  if (!match) return undefined;
  return {
    score: Number(match[1]),
    maxScore: Number(match[2]),
    percentage: Number(match[3]),
  };
};

const sameIds = (left: string[], right: string[]) => {
  if (left.length !== right.length) return false;
  const normalizedLeft = [...left].sort();
  const normalizedRight = [...right].sort();
  return normalizedLeft.every((item, index) => item === normalizedRight[index]);
};

export const isReleaseReadinessProofRecord = (archive: ReleaseArchiveRecord) =>
  archive.id.startsWith("release-readiness-")
  || archive.filename.includes("release-readiness")
  || archive.title.toLowerCase().includes("samenvatting van gereedheidsbewijs")
  || archive.notes?.toLowerCase().includes("gereedheidsexport");

export const buildReleaseReadinessProofFreshness = (
  archive: ReleaseArchiveRecord,
  current: ReleaseReadinessProofCurrentState,
): ReleaseReadinessProofFreshness => {
  const isReadinessProof = isReleaseReadinessProofRecord(archive);
  const storedQuality = parseStoredQuality(archive.markdown);

  if (!isReadinessProof) {
    return {
      isReadinessProof: false,
      status: "review",
      label: "Archiefmomentopname",
      summary: "Dit opgeslagen item is een releasearchief, geen export van gereedheidsbewijs.",
      actionLabel: "Archief apart beoordelen",
      actionSummary: "Gebruik archiefacties voor releasenotities en tagcontext; gebruik acties voor gereedheidsbewijs voor score en versheid van bewijs.",
      reasons: ["Archiefmomentopnamen bewaren releasenotities en tagcontext los van de versheid van het gereedheidsbewijs."],
    };
  }

  const reasons: string[] = [];

  if (archive.decision !== current.rcGoNoGo.decision) {
    reasons.push(`Beslissing veranderd van ${archive.verdictLabel} to ${current.rcGoNoGo.label}.`);
  }

  if (storedQuality) {
    if (storedQuality.score !== current.qualityScore.score || storedQuality.maxScore !== current.qualityScore.maxScore) {
      reasons.push(`Kwaliteitsscore veranderd van ${storedQuality.score}/${storedQuality.maxScore} to ${current.qualityScore.score}/${current.qualityScore.maxScore}.`);
    }
  } else {
    reasons.push("Het opgeslagen gereedheids-markdownbestand bevat geen leesbare kwaliteitsscore.");
  }

  if (!sameIds(archive.evidenceRecordIds, current.evidenceRecordIds)) {
    reasons.push("De set releasebewijzen is veranderd sinds dit bewijs werd opgeslagen.");
  }

  if (!reasons.length) {
    return {
      isReadinessProof: true,
      status: "current",
      label: "Huidig gereedheidsbewijs",
      summary: "Dit opgeslagen gereedheidsbewijs komt overeen met de huidige beslissing, kwaliteitsscore en set releasebewijzen.",
      actionLabel: "Huidig bewijs behouden",
      actionSummary: "Verversen hoeft niet, tenzij je een nieuw gereedheidsbewijs met tijdstempel wilt.",
      reasons: ["Veilig om te beschouwen als het huidige opgeslagen gereedheidsbewijs voor deze cockpitstatus."],
      storedQualityScore: storedQuality?.score,
      storedQualityMaxScore: storedQuality?.maxScore,
      storedQualityPercentage: storedQuality?.percentage,
    };
  }

  return {
    isReadinessProof: true,
    status: storedQuality ? "stale" : "review",
    label: storedQuality ? "Verouderd gereedheidsbewijs" : "Gereedheidsbewijs beoordelen",
    summary: storedQuality
      ? "Dit opgeslagen gereedheidsbewijs komt niet meer overeen met de huidige status van de releasecockpit."
      : "Dit opgeslagen gereedheidsbewijs moet door de operator beoordeeld worden voordat het als actueel geldt.",
    actionLabel: storedQuality ? "Gereedheidsbewijs verversen" : "Details van het bewijs bekijken",
    actionSummary: storedQuality
      ? "Sla een vers gereedheidsbewijs op nadat je de huidige score, blokkades en bewijswijzigingen hebt opgelost of aanvaard."
      : "Vergelijk dit bewijs met de huidige cockpitstatus voordat je het voor releasebeslissingen gebruikt.",
    reasons,
    storedQualityScore: storedQuality?.score,
    storedQualityMaxScore: storedQuality?.maxScore,
    storedQualityPercentage: storedQuality?.percentage,
  };
};
