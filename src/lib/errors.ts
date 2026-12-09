/** Error codes are part of the frozen contract (specs/api.md). */
export type ErrorCode =
  | "VALIDATION_ERROR"
  | "INVALID_JSON"
  | "INVALID_CONTENT_TYPE"
  | "PAYLOAD_TOO_LARGE"
  | "INVALID_NEIGHBOUR"
  | "ASSIGNEE_NOT_FOUND"
  | "UNAUTHORIZED"
  | "INVALID_CREDENTIALS"
  | "FORBIDDEN"
  | "FORBIDDEN_ORIGIN"
  | "NOT_FOUND"
  | "EMAIL_TAKEN"
  | "LAST_ADMIN"
  | "SELF_CHANGE"
  | "INACTIVE_ASSIGNEE"
  | "TASK_ARCHIVED"
  | "TASK_NOT_ARCHIVED"
  | "INTERNAL_ERROR";

export type HttpStatus = 400 | 401 | 403 | 404 | 409 | 500;

export class AppError extends Error {
  constructor(
    public readonly status: HttpStatus,
    public readonly code: ErrorCode,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const badRequest = (code: ErrorCode, message: string, details?: unknown) =>
  new AppError(400, code, message, details);
export const unauthorized = (message = "Authentication required") =>
  new AppError(401, "UNAUTHORIZED", message);
export const forbidden = (message = "You do not have permission to do this") =>
  new AppError(403, "FORBIDDEN", message);
export const notFound = (message = "Not found") => new AppError(404, "NOT_FOUND", message);
export const conflict = (code: ErrorCode, message: string, details?: unknown) =>
  new AppError(409, code, message, details);
