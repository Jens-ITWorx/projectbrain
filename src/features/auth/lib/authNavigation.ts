export const buildEntraStartUrl = (startPath: string, location: Pick<Location, "pathname" | "search" | "hash">) => {
  const returnTo = `${location.pathname}${location.search}${location.hash}`;
  const separator = startPath.includes("?") ? "&" : "?";
  return `${startPath}${separator}returnTo=${encodeURIComponent(returnTo)}`;
};
