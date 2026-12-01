import { HttpErrorResponse } from '@angular/common/http';

/** Normalised error from the API: `{"message": ..., "errors"?: {field: message}}`. */
export interface ApiError {
  status: number; // 0 when the API could not be reached
  message: string;
  fieldErrors: Record<string, string>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringEntries(value: unknown): Record<string, string> {
  if (!isRecord(value)) {
    return {};
  }
  const result: Record<string, string> = {};
  for (const [key, message] of Object.entries(value)) {
    if (typeof message === 'string') {
      result[key] = message;
    }
  }
  return result;
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) {
      return { status: 0, message: 'Cannot reach the API. Check that it is running.', fieldErrors: {} };
    }
    if (error.status === 429) {
      const retryAfter = Number(error.headers.get('Retry-After'));
      const wait = Number.isFinite(retryAfter) && retryAfter > 0 ? ` in ${retryAfter} seconds` : ' shortly';
      return { status: 429, message: `Too many requests. Try again${wait}.`, fieldErrors: {} };
    }
    const body: unknown = error.error;
    const message =
      isRecord(body) && typeof body['message'] === 'string'
        ? body['message']
        : `Request failed (${error.status} ${error.statusText})`;
    return { status: error.status, message, fieldErrors: isRecord(body) ? stringEntries(body['errors']) : {} };
  }
  return { status: -1, message: error instanceof Error ? error.message : 'Unexpected error', fieldErrors: {} };
}
