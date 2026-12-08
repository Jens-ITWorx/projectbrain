import { autonomyProfileSettings, type AutonomyProfile, type AutonomyProfileSettings } from "@projectbrain/contracts";

export type { AutonomyProfileSettings } from "@projectbrain/contracts";

export type AutonomyProfileDefinition = {
  label: string;
  description: string;
  settings?: AutonomyProfileSettings;
};

export const autonomyProfileDefinitions: Record<AutonomyProfile, AutonomyProfileDefinition> = {
  conservative: {
    label: "Voorzichtig",
    description: "Kleinere runs en minder automatische verkenning; geschikt wanneer je vaker wilt meekijken.",
    settings: autonomyProfileSettings.conservative,
  },
  normal: {
    label: "Normaal",
    description: "Veilige, omkeerbare uitvoering met beperkte automatische recovery.",
    settings: autonomyProfileSettings.normal,
  },
  autonomous: {
    label: "Autonoom",
    description: "Grotere runs en meer automatische voortgang binnen dezelfde veiligheidsgrenzen.",
    settings: autonomyProfileSettings.autonomous,
  },
  custom: {
    label: "Aangepast",
    description: "Gebruik eigen grenzen in de geavanceerde instellingen.",
  },
};

export const autonomyProfileOrder: AutonomyProfile[] = ["conservative", "normal", "autonomous", "custom"];
