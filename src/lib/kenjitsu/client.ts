/**
 * Low-level HTTP client for the Kenjitsu API.
 *
 * Every request in the app goes through `kenjitsuRequest`, which centralises:
 * - base URL resolution (configurable through VITE_API_URL)
 * - safe URL/query construction via `URL` and `URLSearchParams`
 * - path-parameter encoding via `pathSegment`
 * - timeouts and external abort signals
 * - JSON parsing and a normalised `KenjitsuError`
 * - a small retry policy for safe GET requests only
 */

export const DEFAULT_KENJITSU_BASE_URL = "https://kenjitsu.vercel.app";

/** Streaming providers exposed by the API. IDs are NOT interchangeable. */
export type StreamingProviderId = "anikoto" | "animeheaven" | "anipm" | "anizone" | "kaa";

/** Metadata providers. Their IDs live in a separate namespace from streaming IDs. */
export type MetadataProviderId = "anilist" | "kitsu";

export type KenjitsuErrorKind = "http" | "network" | "timeout" | "parse" | "aborted";

export interface KenjitsuRequestOptions {
  /** Query parameters. `undefined`, `null` and `""` values are omitted. */
  query?: Record<string, string | number | boolean | null | undefined>;
  signal?: AbortSignal;
  timeoutMs?: number;
  /** Number of extra attempts for safe GET requests. Defaults to 1. */
  retries?: number;
}

export interface KenjitsuErrorInit {
  kind: KenjitsuErrorKind;
  url: string;
  status?: number;
  payload?: unknown;
  cause?: unknown;
}

/** Error type shared by every Kenjitsu call so the UI can render one message. */
export class KenjitsuError extends Error {
  readonly kind: KenjitsuErrorKind;
  readonly url: string;
  readonly status?: number;
  readonly payload?: unknown;
  readonly reason?: unknown;

  constructor(message: string, init: KenjitsuErrorInit) {
    super(message);
    this.name = "KenjitsuError";
    this.kind = init.kind;
    this.url = init.url;
    this.status = init.status;
    this.payload = init.payload;
    this.reason = init.cause;
  }
}

export function isKenjitsuError(error: unknown): error is KenjitsuError {
  return error instanceof KenjitsuError;
}

export function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === "AbortError") ||
    (isKenjitsuError(error) && error.kind === "aborted")
  );
}

/** User-facing copy for a failed request. */
export function describeKenjitsuError(error: unknown): string {
  if (isAbortError(error)) {
    return "Request cancelled.";
  }
  if (!isKenjitsuError(error)) {
    return "Something went wrong while loading anime data.";
  }
  if (error.kind === "timeout") {
    return "Kenjitsu took too long to respond. Please try again.";
  }
  if (error.kind === "network") {
    return "Could not reach the Kenjitsu API. Check your connection and try again.";
  }
  if (error.status === 404) {
    return "This title is not available from the selected provider.";
  }
  if (error.status === 429) {
    return "Kenjitsu is rate limiting requests. Please wait a moment and retry.";
  }
  if (error.status && error.status >= 500) {
    return "Kenjitsu or one of its upstream providers is currently unavailable.";
  }
  return error.message || "Something went wrong while loading anime data.";
}

export function getKenjitsuBaseUrl(): string {
  const configured =
    typeof import.meta !== "undefined" ? (import.meta.env?.VITE_API_URL as string | undefined) : undefined;
  const base = configured?.trim() || DEFAULT_KENJITSU_BASE_URL;
  return base.replace(/\/+$/, "");
}

/** Percent-encodes a single path parameter (slug, episode id, status, ...). */
export function pathSegment(value: string | number): string {
  return encodeURIComponent(String(value));
}

/**
 * Builds an absolute Kenjitsu URL from a path and query values.
 * Throws for paths that are not rooted, so a caller can never accidentally
 * concatenate two different origins.
 */
export function buildKenjitsuUrl(
  path: string,
  query?: Record<string, string | number | boolean | null | undefined>,
  baseUrl: string = getKenjitsuBaseUrl()
): string {
  if (!path.startsWith("/")) {
    throw new Error(`Kenjitsu paths must start with "/": ${path}`);
  }
  const url = new URL(`${baseUrl.replace(/\/+$/, "")}${path}`);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === "") continue;
      url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

function extractErrorMessage(payload: unknown, status: number, url: string): string {
  if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>;
    const detail = record.error ?? record.message ?? record.detail;
    if (typeof detail === "string" && detail.trim().length > 0) {
      return `${detail} (HTTP ${status})`;
    }
  }
  return `Kenjitsu request failed with HTTP ${status} for ${url}`;
}

async function parseJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (text.trim().length === 0) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

/**
 * Performs a GET request against Kenjitsu.
 *
 * Retries only apply to idempotent GET calls and only for network, timeout and
 * 5xx failures. Client errors (4xx) are never retried and abort signals are
 * always honoured, so retries can never run forever.
 */
export async function kenjitsuRequest<T>(
  path: string,
  options: KenjitsuRequestOptions = {}
): Promise<T> {
  const { query, signal, timeoutMs = 15_000 } = options;
  const maxRetries = Math.max(0, options.retries ?? 1);
  const url = buildKenjitsuUrl(path, query);

  let attempt = 0;
  for (;;) {
    if (signal?.aborted) {
      throw new KenjitsuError("Request aborted", { kind: "aborted", url });
    }

    const controller = new AbortController();
    const onAbort = () => controller.abort();
    signal?.addEventListener("abort", onAbort);
    const timedOut = { value: false };
    const timeoutId = setTimeout(() => {
      timedOut.value = true;
      controller.abort();
    }, timeoutMs);

    try {
      const response = await fetch(url, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });
      const payload = await parseJson(response);

      if (!response.ok) {
        throw new KenjitsuError(extractErrorMessage(payload, response.status, url), {
          kind: "http",
          url,
          status: response.status,
          payload,
        });
      }
      if (payload === null) {
        throw new KenjitsuError("Kenjitsu returned an empty response.", {
          kind: "parse",
          url,
        });
      }
      return payload as T;
    } catch (error) {
      const abortedByCaller = signal?.aborted === true;
      if (error instanceof KenjitsuError) {
        const retryable = error.status !== undefined && error.status >= 500;
        if (retryable && attempt < maxRetries && !abortedByCaller) {
          attempt += 1;
          continue;
        }
        throw error;
      }

      if (abortedByCaller) {
        throw new KenjitsuError("Request aborted", { kind: "aborted", url, cause: error });
      }

      const isTimeout = timedOut.value || (error instanceof DOMException && error.name === "AbortError");
      const wrapped = new KenjitsuError(
        isTimeout ? `Kenjitsu request timed out after ${timeoutMs}ms.` : "Network request to Kenjitsu failed.",
        { kind: isTimeout ? "timeout" : "network", url, cause: error }
      );
      if (attempt < maxRetries) {
        attempt += 1;
        continue;
      }
      throw wrapped;
    } finally {
      clearTimeout(timeoutId);
      signal?.removeEventListener("abort", onAbort);
    }
  }
}

/**
 * Shared TanStack Query retry policy: one retry, never for aborts, 4xx or
 * other client errors. Timeouts, network failures and 5xx are retryable.
 */
export function shouldRetryRequest(failureCount: number, error: unknown): boolean {
  if (isAbortError(error)) return false;
  if (isKenjitsuError(error) && error.status !== undefined && error.status < 500) {
    return false;
  }
  return failureCount < 1;
}

/** Returns the first string that is present and non-empty. */
export function firstString(...values: Array<string | null | undefined>): string | undefined {
  for (const value of values) {
    if (typeof value === "string" && value.trim().length > 0) return value;
  }
  return undefined;
}

/** Coerces API numbers that arrive as strings (e.g. ratings) without inventing values. */
export function toFiniteNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

/** Normalises pagination fields shared by every paginated Kenjitsu response. */
export function normalizePagination(
  currentPage: unknown,
  hasNextPage: unknown,
  lastPage: unknown,
  requestedPage: number
): { currentPage: number; hasNextPage: boolean; lastPage: number | null; totalPages: number } {
  const rawPage = toFiniteNumber(currentPage);
  // The API reports `currentPage: 0` when a page has no results.
  const page = rawPage !== undefined && rawPage > 0 ? rawPage : requestedPage;
  const rawLast = toFiniteNumber(lastPage);
  const last = rawLast !== undefined && rawLast > 0 ? rawLast : null;
  const next = hasNextPage === true || (last !== null && page < last);
  const totalPages = last ?? (next ? page + 1 : page);
  return {
    currentPage: page,
    hasNextPage: next,
    lastPage: last ?? null,
    totalPages,
  };
}
