export class ProjectBrainError extends Error {
  name = "ProjectBrainError" as const;
  requestId?: string;

  constructor(message: string, requestId?: string) {
    super(message);
    this.requestId = requestId;
  }
}

export const createMissingError = (resource: string, id?: string) =>
  new ProjectBrainError(`${resource} not found${id ? ` (id: ${id})` : ""}`);
