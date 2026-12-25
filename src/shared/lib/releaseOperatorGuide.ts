export type OperatorGuideStep = {
  id: string;
  label: string;
  purpose: string;
  command: string;
  expectedSignal: string;
};

export type OperatorGuideLink = {
  label: string;
  route: string;
  purpose: string;
};

export const operatorReleaseSteps: OperatorGuideStep[] = [
  {
    id: "exact-head-validation",
    label: "1. De exacte head van de wijziging controleren",
    purpose: "Bewijs de beoordeelde bronrevisie voordat die in aanmerking komt voor integratie in de beschermde main.",
    command: "Voer beheerde controle op de exacte head uit, plus elk gericht PostgreSQL- of echte-browserprofiel dat het gewijzigde contract vereist.",
    expectedSignal: "Elke vereiste poort is geslaagd op de exacte beoordeelde head-SHA.",
  },
  {
    id: "protected-main-merge",
    label: "2. Mergen via de beschermde main",
    purpose: "Integreer alleen de beoordeelde en gecontroleerde head, zonder branchebeveiliging te omzeilen.",
    command: "Beoordeel de pull request en merge de SHA-vergrendelde gecontroleerde head in de beschermde main.",
    expectedSignal: "De beschermde main schuift op via een beoordeelde merge en toont één exacte samengevoegde SHA.",
  },
  {
    id: "post-merge-validation",
    label: "3. De samengevoegde SHA controleren",
    purpose: "Koppel bewijs na de merge aan de onveranderlijke revisie die de productielevering zal gebruiken.",
    command: "Vereis Managed validation / full (push), plus Main integration / integration (push) als runtime of opslag veranderd is, op de exacte samengevoegde SHA.",
    expectedSignal: "De vereiste push-contexten zijn geslaagd voor dezelfde samengevoegde SHA.",
  },
  {
    id: "runnerless-delivery",
    label: "4. Runnerloze levering controleren",
    purpose: "Laat de Deployment Controller van root de productiewijziging beheren en bewijs dat de revisies gelijk zijn.",
    command: "Lees het begrensde ontvangstbewijs van de ProjectBrain Deployment Controller voor de samengevoegde SHA; deploy niet vanaf een CI-runner of Tower-shell.",
    expectedSignal: "Het ontvangstbewijs van jens/projectbrain meldt de exacte SHA met status deployed, receiptStatus verified en controleresultaat pass.",
  },
  {
    id: "runtime-smoke",
    label: "5. Runtime apart controleren",
    purpose: "Bevestig dat de gedeployde applicatie bruikbaar is zonder gezondheid te verwarren met bronidentiteit.",
    command: "Ververs Systeemstatus en doorloop één representatieve geauthenticeerde productflow voor het gewijzigde onderdeel.",
    expectedSignal: "De runtime is gezond en gereed en de representatieve flow heeft geen tegenstrijdige status of fout voor de gebruiker.",
  },
  {
    id: "recovery-evidence",
    label: "6. Herstelbewijs bevestigen indien nodig",
    purpose: "Houd back-up- en herstelbewijs in lijn met het releasebeleid zonder productie te wijzigen louter voor cosmetisch bewijs.",
    command: "Volg het huidige herstelrunbook wanneer de releasepoort vers back-upbewijs of geïsoleerd herstelbewijs vereist.",
    expectedSignal: "Het vereiste herstelbewijs bestaat en de grens van de live gegevens blijft beschermd.",
  },
  {
    id: "formal-publication",
    label: "7. Alleen een tag of release publiceren wanneer vereist",
    purpose: "Houd releasebeheer gescheiden van de implementatie en het deploymentbewijs.",
    command: "Maak de goedgekeurde tag of Gitea-release pas nadat controle op de exacte SHA, een geverifieerd controllerbewijs en de runtime-smoketest voltooid zijn.",
    expectedSignal: "Elke gepubliceerde release wijst naar een reeds gecontroleerde revisie en vervangt het deploymentbewijs niet.",
  },
];

export const operatorGuideLinks: OperatorGuideLink[] = [
  {
    label: "Portfolio",
    route: "/portfolio",
    purpose: "Bevestig de huidige aandachtspunten van het portfolio, lopend werk en recente resultaten.",
  },
  {
    label: "Projecten",
    route: "/projects",
    purpose: "Open het relevante project en controleer de huidige toestand en de volgende actie.",
  },
  {
    label: "Platform",
    route: "/platform",
    purpose: "Bekijk technische details over runners, repositories en diagnostiek stap voor stap opengeklapt.",
  },
];
