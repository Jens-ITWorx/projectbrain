import type { ApiErrorResponse, ApiResponse, ValidationIssue } from "@projectbrain/contracts";
import type { RequestId } from "../types/api.js";

const currentTimestamp = () => new Date().toISOString();

export const successEnvelope = <T>(
  data: T,
  requestId: RequestId,
): ApiResponse<T> => ({
  data,
  meta: {
    requestId,
    timestamp: currentTimestamp(),
  },
});

export const errorEnvelope = (
  code: string,
  message: string,
  requestId: RequestId,
  validation?: ValidationIssue[],
): ApiErrorResponse => ({
  error: {
    code,
    message,
    ...(validation?.length ? { validation } : {}),
  },
  meta: {
    requestId,
    timestamp: currentTimestamp(),
  },
});
