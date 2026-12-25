const rawEndpointPatterns = [
  /method\s+(get|post|put|patch|delete)\s+is not supported/i,
  /cannot\s+(get|post|put|patch|delete)\s+\//i,
  /^not found$/i,
  /^404(?:\s|$)/i,
];

export const getUserFacingError = (error: unknown, fallback: string) => {
  const message = error instanceof Error ? error.message.trim() : typeof error === "string" ? error.trim() : "";
  if (!message) return fallback;

  if (rawEndpointPatterns.some((pattern) => pattern.test(message))) {
    return "Deze functie is in de huidige modus nog niet gekoppeld. Controleer de backendverbinding of werk verder via de lokale projectflow.";
  }
  if (/failed to fetch|network error|load failed|econnrefused|fetch failed/i.test(message)) {
    return "ProjectBrain kon de server niet bereiken. Controleer de verbinding en probeer opnieuw.";
  }
  if (/unauthori[sz]ed|forbidden|\b401\b|\b403\b/i.test(message)) {
    return "Je sessie of toegangsrechten laten deze actie niet toe. Meld opnieuw aan of controleer je rechten.";
  }

  // Programming errors say nothing to a person.
  if ((error instanceof TypeError || error instanceof SyntaxError) || /cannot read propert|is not a function|is not iterable|unexpected token|unexpected end of json/i.test(message)) return fallback;

  return message;
};
