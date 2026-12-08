import type { SearchResult } from "@/shared/lib/projectSearch";

type CommandSearchResult = Pick<SearchResult, "description" | "id" | "label" | "projectId" | "route" | "type">;
type NavigationSearchItem = {
  label: string;
  description: string;
  path: string;
  shortLabel?: string;
  searchTerms?: string;
  workflow?: string;
};

const normalizeSearchText = (value: string) => value
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLocaleLowerCase("nl-BE")
  .trim();

export const getCommandResultKey = (result: CommandSearchResult) => (
  `${result.route}|${normalizeSearchText(result.label)}`
);

const getResultScore = (result: CommandSearchResult, normalizedQuery: string, terms: string[]) => {
  const label = normalizeSearchText(result.label);
  const type = normalizeSearchText(result.type);
  const projectId = normalizeSearchText(result.projectId);
  const description = normalizeSearchText(result.description);
  const route = normalizeSearchText(result.route);
  const searchableText = `${label} ${type} ${projectId} ${description} ${route}`;

  if (!terms.every((term) => searchableText.includes(term))) return undefined;
  if (label === normalizedQuery) return 0;
  if (label.startsWith(normalizedQuery)) return 10;
  if (label.includes(normalizedQuery)) return 20;
  if (`${type} ${projectId}`.includes(normalizedQuery)) return 30;
  if (description.includes(normalizedQuery)) return 40;
  return 50;
};

const getNavigationScore = (item: NavigationSearchItem, normalizedQuery: string, terms: string[]) => {
  const label = normalizeSearchText(item.label);
  const shortLabel = normalizeSearchText(item.shortLabel ?? "");
  const description = normalizeSearchText(item.description);
  const searchTerms = normalizeSearchText(item.searchTerms ?? "");
  const workflow = normalizeSearchText(item.workflow ?? "");
  const path = normalizeSearchText(item.path);
  const searchableText = `${label} ${shortLabel} ${description} ${searchTerms} ${workflow} ${path}`;

  if (!terms.every((term) => searchableText.includes(term))) return undefined;
  if (label === normalizedQuery || shortLabel === normalizedQuery) return 0;
  if (label.startsWith(normalizedQuery)) return 10;
  if (shortLabel.startsWith(normalizedQuery)) return 12;
  if (label.includes(normalizedQuery)) return 20;
  if (shortLabel.includes(normalizedQuery)) return 22;
  if (searchTerms.includes(normalizedQuery)) return 30;
  if (description.includes(normalizedQuery)) return 40;
  if (path.includes(normalizedQuery)) return 45;
  if (workflow.includes(normalizedQuery)) return 50;
  return 60;
};

export const rankCommandResults = <T extends CommandSearchResult>(
  results: T[],
  query: string,
  limit: number,
  excludedKeys: ReadonlySet<string> = new Set(),
): T[] => {
  const normalizedQuery = normalizeSearchText(query);
  const terms = normalizedQuery.split(/\s+/).filter(Boolean);
  const seen = new Set(excludedKeys);

  return results
    .map((result, index) => ({
      index,
      result,
      score: normalizedQuery ? getResultScore(result, normalizedQuery, terms) : 0,
    }))
    .filter((candidate): candidate is typeof candidate & { score: number } => candidate.score !== undefined)
    .sort((left, right) => (
      left.score - right.score
      || left.result.label.localeCompare(right.result.label, "nl-BE")
      || left.index - right.index
    ))
    .flatMap(({ result }) => {
      const key = getCommandResultKey(result);
      if (seen.has(key)) return [];
      seen.add(key);
      return [result];
    })
    .slice(0, limit);
};

export const rankNavigationItems = <T extends NavigationSearchItem>(items: T[], query: string, limit: number): T[] => {
  const normalizedQuery = normalizeSearchText(query);
  const terms = normalizedQuery.split(/\s+/).filter(Boolean);
  const seenPaths = new Set<string>();

  return items
    .map((item, index) => ({
      index,
      item,
      score: normalizedQuery ? getNavigationScore(item, normalizedQuery, terms) : 0,
    }))
    .filter((candidate): candidate is typeof candidate & { score: number } => candidate.score !== undefined)
    .sort((left, right) => (
      left.score - right.score
      || left.item.label.localeCompare(right.item.label, "nl-BE")
      || left.index - right.index
    ))
    .flatMap(({ item }) => {
      if (seenPaths.has(item.path)) return [];
      seenPaths.add(item.path);
      return [item];
    })
    .slice(0, limit);
};
