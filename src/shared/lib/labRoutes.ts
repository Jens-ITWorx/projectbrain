import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { isLabRoute } from "@/shared/lib/routeRegistry";

/** Links to modules that are switched off in real mode would end on a dead page; hide them instead. */
export const labRoutesAvailable = projectBrainClientMode !== "real";
export const isRouteAvailable = (path: string) => labRoutesAvailable || !isLabRoute(path);
