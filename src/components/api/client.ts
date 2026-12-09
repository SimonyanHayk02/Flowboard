export class ApiError extends Error {
  code: string;
  status: number;
  details?: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

type Method = "GET" | "POST" | "PATCH";

async function request<T>(method: Method, path: string, body?: unknown): Promise<T> {
  const init: RequestInit = { method, credentials: "same-origin" };
  if (method !== "GET") {
    init.headers = { "Content-Type": "application/json" };
    init.body = JSON.stringify(body ?? {});
  }
  let res: Response;
  try {
    res = await fetch(path, init);
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Network error, please try again");
  }
  if (res.status === 204) return undefined as T;
  const json = (await res.json().catch(() => null)) as {
    data?: T;
    error?: { code?: string; message?: string; details?: unknown };
  } | null;
  if (!res.ok) {
    if (res.status === 401 && typeof window !== "undefined" && window.location.pathname !== "/login") {
      // Intentional full reload: drops all client state on session loss.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/login");
    }
    throw new ApiError(
      res.status,
      json?.error?.code ?? "UNKNOWN",
      json?.error?.message ?? `Request failed (${res.status})`,
      json?.error?.details,
    );
  }
  return json?.data as T;
}

export const api = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T>(path: string, body?: unknown) => request<T>("POST", path, body),
  patch: <T>(path: string, body?: unknown) => request<T>("PATCH", path, body),
};

const FRIENDLY: Record<string, string> = {
  INACTIVE_ASSIGNEE: "That user is deactivated and cannot be assigned.",
  ASSIGNEE_NOT_FOUND: "The selected assignee no longer exists.",
  TASK_ARCHIVED: "This task is archived and cannot be changed.",
  TASK_NOT_ARCHIVED: "This task is not archived.",
  FORBIDDEN: "You are not allowed to do that.",
  INVALID_NEIGHBOUR: "The board changed, please try again.",
  SELF_CHANGE: "You cannot demote or deactivate yourself.",
  LAST_ADMIN: "There must be at least one active admin.",
  EMAIL_TAKEN: "That email is already in use.",
  NOT_FOUND: "Not found. It may have been removed.",
};

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return FRIENDLY[err.code] ?? err.message;
  return err instanceof Error ? err.message : "Something went wrong";
}
