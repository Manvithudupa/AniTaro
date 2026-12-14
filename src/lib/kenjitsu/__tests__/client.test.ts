import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildKenjitsuUrl,
  KenjitsuError,
  kenjitsuRequest,
  normalizePagination,
  pathSegment,
  shouldRetryRequest,
} from "../client";

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
    json: async () => body,
  } as unknown as Response;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("buildKenjitsuUrl", () => {
  it("uses the configured base URL and encodes query values", () => {
    const url = buildKenjitsuUrl(
      "/api/anikoto/anime/search",
      { q: "attack on titan", page: 2 },
      "https://kenjitsu.example"
    );
    const parsed = new URL(url);
    expect(parsed.origin).toBe("https://kenjitsu.example");
    expect(parsed.pathname).toBe("/api/anikoto/anime/search");
    expect(parsed.searchParams.get("q")).toBe("attack on titan");
    expect(parsed.searchParams.get("page")).toBe("2");
  });

  it("omits empty query values instead of sending them", () => {
    const url = buildKenjitsuUrl("/api/anikoto/anime/sources/x", {
      version: undefined,
      server: "",
      page: null,
    });
    expect(url).not.toContain("version=");
    expect(url).not.toContain("server=");
    expect(url).not.toContain("page=");
  });

  it("rejects paths that are not rooted", () => {
    expect(() => buildKenjitsuUrl("api/anikoto/anime/home")).toThrow(/must start with/);
  });

  it("encodes path segments so slashes and query markers cannot escape", () => {
    const segment = pathSegment("a/b+c=d?e#f");
    expect(segment).toBe("a%2Fb%2Bc%3Dd%3Fe%23f");
    const url = buildKenjitsuUrl(`/api/anikoto/anime/${segment}`, undefined, "https://kenjitsu.example");
    expect(url).toBe("https://kenjitsu.example/api/anikoto/anime/a%2Fb%2Bc%3Dd%3Fe%23f");
  });
});

describe("kenjitsuRequest", () => {
  it("maps documented error payloads to KenjitsuError", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({ error: "Invalid format: 'tv'. Expected one of TV, MOVIE, SPECIALS, OVA, ONA." }, 400)
      )
    );

    await expect(kenjitsuRequest("/api/anikoto/anime/format/tv")).rejects.toMatchObject({
      name: "KenjitsuError",
      kind: "http",
      status: 400,
    });

    const error = await kenjitsuRequest("/api/anikoto/anime/format/tv").catch((caught) => caught);
    expect(error).toBeInstanceOf(KenjitsuError);
    expect((error as KenjitsuError).message).toContain("Invalid format");
  });

  it("does not retry client errors", async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ error: "Not Found" }, 404));
    vi.stubGlobal("fetch", fetchMock);

    await expect(kenjitsuRequest("/api/anikoto/anime/missing", { retries: 2 })).rejects.toMatchObject({
      status: 404,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("retries a 5xx response once and can recover", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ error: "upstream failure" }, 502))
      .mockResolvedValueOnce(jsonResponse({ data: [] }, 200));
    vi.stubGlobal("fetch", fetchMock);

    const result = await kenjitsuRequest<{ data: unknown[] }>("/api/anikoto/anime/home", { retries: 1 });
    expect(result.data).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("honours an already-aborted signal without calling fetch", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const controller = new AbortController();
    controller.abort();

    await expect(
      kenjitsuRequest("/api/anikoto/anime/home", { signal: controller.signal })
    ).rejects.toMatchObject({ kind: "aborted" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("wraps network failures after exhausting retries", async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(kenjitsuRequest("/api/anikoto/anime/home", { retries: 1 })).rejects.toMatchObject({
      kind: "network",
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("normalizePagination", () => {
  it("handles a null lastPage with hasNextPage", () => {
    expect(normalizePagination(1, true, null, 1)).toEqual({
      currentPage: 1,
      hasNextPage: true,
      lastPage: null,
      totalPages: 2,
    });
  });

  it("derives hasNextPage from lastPage when omitted", () => {
    expect(normalizePagination(3, undefined, 5, 3)).toMatchObject({
      hasNextPage: true,
      totalPages: 5,
    });
  });

  it("falls back to the requested page for malformed values", () => {
    expect(normalizePagination(undefined, undefined, undefined, 4)).toEqual({
      currentPage: 4,
      hasNextPage: false,
      lastPage: null,
      totalPages: 4,
    });
  });

  it("treats the documented `currentPage: 0` empty page as the requested page", () => {
    expect(normalizePagination(0, false, 0, 7)).toEqual({
      currentPage: 7,
      hasNextPage: false,
      lastPage: null,
      totalPages: 7,
    });
  });
});

describe("shouldRetryRequest", () => {
  const httpError = (status: number) =>
    new KenjitsuError(`HTTP ${status}`, { kind: "http", url: "https://example", status });

  it("retries retryable failures once", () => {
    expect(shouldRetryRequest(0, httpError(500))).toBe(true);
    expect(shouldRetryRequest(0, new KenjitsuError("offline", { kind: "network", url: "https://example" }))).toBe(
      true
    );
  });

  it("never retries client errors, aborts, or an exhausted retry", () => {
    expect(shouldRetryRequest(0, httpError(400))).toBe(false);
    expect(shouldRetryRequest(0, httpError(404))).toBe(false);
    expect(shouldRetryRequest(0, httpError(500))).toBe(true);
    expect(shouldRetryRequest(1, httpError(500))).toBe(false);
    expect(
      shouldRetryRequest(0, new KenjitsuError("aborted", { kind: "aborted", url: "https://example" }))
    ).toBe(false);
    expect(shouldRetryRequest(0, new DOMException("Aborted", "AbortError"))).toBe(false);
  });
});
