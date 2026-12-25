/**
 * Every project gets its own sign: a route through the six points of the
 * ProjectBrain mark, plus one of ten line colours. Both follow from the project
 * id alone, so a project looks the same everywhere without storing anything.
 * The colour is identity only. It never expresses a status. `color` follows
 * the theme.
 */
export type MarkPoint = readonly [x: number, y: number];
export type MarkEdge = readonly [from: number, to: number];

export const markPoints: readonly MarkPoint[] = [[18, 20], [50, 8], [82, 22], [30, 52], [70, 54], [50, 88]];
export const markEdges: readonly MarkEdge[] = [[0, 1], [1, 2], [0, 3], [1, 3], [1, 4], [2, 4], [3, 4], [3, 5], [4, 5]];
export const LINE_COLOR_COUNT = 10;
const ROUTE_LENGTH = 4;

const hash = (value: string) => {
  let result = 2166136261;
  for (const character of value) result = Math.imul(result ^ (character.codePointAt(0) ?? 0), 16777619);
  return result >>> 0;
};

export const projectSign = (projectId: string): { edges: MarkEdge[]; color: string } => {
  let state = hash(projectId);
  const next = () => (state = Math.imul(state ^ (state >>> 13), 1540483477) >>> 0);
  const visited = new Set([state % markPoints.length]);
  const edges: MarkEdge[] = [];
  while (edges.length < ROUTE_LENGTH) {
    const open = markEdges.filter(([from, to]) => visited.has(from) !== visited.has(to));
    const edge = open[next() % open.length];
    edges.push(edge);
    edge.forEach((point) => visited.add(point));
  }
  const line = (hash(`${projectId}:l56`) % LINE_COLOR_COUNT) + 1;
  return { edges, color: `var(--pb-line-${line})` };
};
