import type { ExamsResponse } from "./types";

export type ApiErrorKind =
  | "invalid_credentials"
  | "login_disabled"
  | "myku_unavailable"
  | "database_unavailable"
  | "invalid_request"
  | "network"
  | "unknown";

export class ApiError extends Error {
  readonly kind: ApiErrorKind;

  constructor(kind: ApiErrorKind) {
    super(kind);
    this.kind = kind;
  }
}

const KNOWN: ApiErrorKind[] = [
  "invalid_credentials",
  "login_disabled",
  "myku_unavailable",
  "database_unavailable",
  "invalid_request",
];

export async function errorFromResponse(response: Response): Promise<ApiError> {
  try {
    const body = (await response.json()) as { detail?: unknown };
    const detail = body.detail;
    if (typeof detail === "string" && (KNOWN as string[]).includes(detail)) {
      return new ApiError(detail as ApiErrorKind);
    }
  } catch {
    // A body that is not JSON falls through to the status-based guess.
  }
  if (response.status === 401) return new ApiError("invalid_credentials");
  if (response.status === 502) return new ApiError("myku_unavailable");
  if (response.status === 503) return new ApiError("login_disabled");
  return new ApiError("unknown");
}

export async function fetchExams(username: string, password: string): Promise<ExamsResponse> {
  if (import.meta.env.VITE_DEMO) {
    const { sampleResponse } = await import("@/dev/sample");
    await new Promise((resolve) => setTimeout(resolve, location.search.includes("autologin") ? 0 : 600));
    return sampleResponse();
  }
  let response: Response;
  try {
    response = await fetch("/api/exams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
  } catch {
    throw new ApiError("network");
  }
  if (!response.ok) throw await errorFromResponse(response);
  return (await response.json()) as ExamsResponse;
}
