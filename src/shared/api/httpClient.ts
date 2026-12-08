import type { ApiMeta, ApiResponse, ValidationIssue } from "./types";
import { apiEnvelopeSchema } from "@projectbrain/contracts";

type ApiErrorEnvelope = {
  error: {
    code: string;
    message: string;
    validation?: ValidationIssue[];
  };
  meta: ApiMeta;
};

type RequestOptions = {
  body?: unknown;
  headers?: HeadersInit;
};

type ParsedEnvelope<T> = ApiResponse<T> | ApiErrorEnvelope;
let csrfToken: string | undefined;

export const setApiCsrfToken = (token?: string) => {
  csrfToken = token;
};

const trimTrailingSlash = (value: string) => value.replace(/\/+$/, "");
const trimLeadingSlash = (value: string) => value.replace(/^\/+/, "");

export class ApiError extends Error {
  code: string;
  statusCode: number;
  requestId?: string;
  validation?: ValidationIssue[];

  constructor(envelope: ApiErrorEnvelope, statusCode: number) {
    super(envelope.error.message);
    this.name = "ApiError";
    this.code = envelope.error.code;
    this.statusCode = statusCode;
    this.requestId = envelope.meta.requestId;
    this.validation = envelope.error.validation;
  }
}

export const projectBrainApiBaseUrl = trimTrailingSlash(
  import.meta.env.VITE_PROJECTBRAIN_API_URL ?? "",
);

const toUrl = (path: string): string => {
  const normalizedPath = trimLeadingSlash(path);
  return projectBrainApiBaseUrl
    ? `${projectBrainApiBaseUrl}/${normalizedPath}`
    : `/${normalizedPath}`;
};

const parseEnvelope = async <T>(response: Response): Promise<ParsedEnvelope<T>> => {
  const text = await response.text();

  if (!text) {
    const requestId = response.headers.get("x-request-id") ?? "unknown-request";
    return {
      error: {
        code: response.ok ? "EMPTY_RESPONSE" : "HTTP_ERROR",
        message: response.ok ? "The API returned an empty response." : response.statusText,
      },
      meta: { requestId, timestamp: new Date().toISOString() },
    };
  }

  try {
    const parsed = apiEnvelopeSchema.safeParse(JSON.parse(text));
    if (!parsed.success) {
      const requestId = response.headers.get("x-request-id") ?? "unknown-request";
      return { error: { code: "API_CONTRACT_VIOLATION", message: "The API response does not match the canonical envelope contract." }, meta: { requestId, timestamp: new Date().toISOString() } };
    }
    return parsed.data as ParsedEnvelope<T>;
  } catch {
    const requestId = response.headers.get("x-request-id") ?? "unknown-request";
    return {
      error: {
        code: "INVALID_JSON_RESPONSE",
        message: "The API returned a response that could not be parsed as JSON.",
      },
      meta: { requestId, timestamp: new Date().toISOString() },
    };
  }
};

const asErrorEnvelope = <T>(envelope: ParsedEnvelope<T>, response: Response): ApiErrorEnvelope => {
  if ("error" in envelope && envelope.error?.message) return envelope;
  const requestId = response.headers.get("x-request-id") ?? envelope.meta?.requestId ?? "unknown-request";
  return {
    error: {
      code: `HTTP_${response.status || "ERROR"}`,
      message: response.statusText || `The API request failed with HTTP ${response.status || "error"}.`,
    },
    meta: { requestId, timestamp: new Date().toISOString() },
  };
};

const request = async <T>(
  method: string,
  path: string,
  options: RequestOptions = {},
): Promise<ApiResponse<T>> => {
  const response = await fetch(toUrl(path), {
    method,
    credentials: "include",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(csrfToken && method !== "GET" ? { "x-csrf-token": csrfToken } : {}),
      ...options.headers,
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const envelope = await parseEnvelope<T>(response);

  if (!response.ok || "error" in envelope) {
    throw new ApiError(asErrorEnvelope(envelope, response), response.status);
  }

  return envelope;
};

// Several components poll the same portfolio endpoints (header, page,
// dashboard). Shared GETs collapse concurrent identical requests and reuse a
// response for a short window; any mutation clears the window so a reload after
// a write is always fresh.
const sharedGetCache = new Map<string, { expiresAt: number; promise: Promise<unknown> }>();
const clearSharedGets = () => sharedGetCache.clear();
const mutate = <T>(method: "POST" | "PUT" | "PATCH" | "DELETE", path: string, options?: RequestOptions) => {
  clearSharedGets();
  return request<T>(method, path, options).finally(clearSharedGets);
};

export const httpClient = {
  get: <T>(path: string, options?: RequestOptions) => request<T>("GET", path, options),
  sharedGet: <T>(path: string, maxAgeMs = 2_000): Promise<ApiResponse<T>> => {
    const cached = sharedGetCache.get(path);
    if (cached && cached.expiresAt > Date.now()) return cached.promise as Promise<ApiResponse<T>>;
    const promise = request<T>("GET", path);
    sharedGetCache.set(path, { expiresAt: Date.now() + maxAgeMs, promise });
    promise.catch(() => { if (sharedGetCache.get(path)?.promise === promise) sharedGetCache.delete(path); });
    return promise;
  },
  post: <T>(path: string, body?: unknown, options?: RequestOptions) => mutate<T>("POST", path, { ...options, body }),
  put: <T>(path: string, body?: unknown, options?: RequestOptions) => mutate<T>("PUT", path, { ...options, body }),
  patch: <T>(path: string, body?: unknown, options?: RequestOptions) => mutate<T>("PATCH", path, { ...options, body }),
  delete: <T>(path: string, options?: RequestOptions) => mutate<T>("DELETE", path, options),
  downloadBlob: async (path: string): Promise<Blob> => {
    const response = await fetch(toUrl(path), { method: "GET", credentials: "include" });
    if (!response.ok) {
      const envelope = await parseEnvelope<unknown>(response);
      throw new ApiError(envelope as ApiErrorEnvelope, response.status);
    }
    return response.blob();
  },
};
