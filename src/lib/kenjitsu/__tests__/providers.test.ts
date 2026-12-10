import { afterEach, describe, expect, it, vi } from "vitest";
import { getAnikotoSources } from "../anikoto";
import { getProviderAdapter } from "../providers";

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
    json: async () => body,
  } as unknown as Response;
}

function stubFetch(body: unknown) {
  const fetchMock = vi.fn(async () => jsonResponse(body));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function lastUrl(fetchMock: ReturnType<typeof vi.fn>): URL {
  return new URL(String(fetchMock.mock.calls.at(-1)?.[0]));
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("documented provider sources parameters", () => {
  it("sends no query parameters for KickAssAnime sources", async () => {
    const fetchMock = stubFetch({
      headers: { Referer: "https://krussdomi.com/" },
      data: { sources: [{ url: "https://hls.krussdomi.com/master.m3u8", isM3u8: true, type: "hls" }] },
    });

    const sources = await getProviderAdapter("kaa").sources(
      "slug$episode$ep-1-f897b3",
      { version: "sub", server: "vidstreaming" }
    );
    const url = lastUrl(fetchMock);

    expect(url.pathname).toBe("/api/kaa/sources/slug%24episode%24ep-1-f897b3");
    expect(url.search).toBe("");
    expect(sources.sources[0].type).toBe("hls");
    expect(sources.referer).toBe("https://krussdomi.com/");
  });

  it("sends no query parameters for AnimeHeaven sources", async () => {
    const fetchMock = stubFetch({
      headers: { Referer: "https://animeheaven.me/" },
      data: { sources: [{ url: "https://rt.animeheaven.me/video.mp4?x", isM3u8: false, type: "video/mp4" }] },
    });

    await getProviderAdapter("animeheaven").sources("abc-$tk$-xyz", { version: "dub" });
    const url = lastUrl(fetchMock);
    expect(url.pathname).toBe("/api/animeheaven/sources/abc-%24tk%24-xyz");
    expect(url.search).toBe("");
  });

  it("sends only the documented version for Anipm sources", async () => {
    const fetchMock = stubFetch({ data: { sources: [] } });
    await getProviderAdapter("anipm").sources("8384-1", { version: "dub", server: "ignored" });
    const url = lastUrl(fetchMock);
    expect(url.searchParams.get("version")).toBe("dub");
    expect(url.searchParams.has("server")).toBe(false);
  });

  it("sends no query parameters for Anizone sources", async () => {
    const fetchMock = stubFetch({ data: { sources: [] } });
    await getProviderAdapter("anizone").sources("bleach-ul5zmckr-episode-12", {});
    expect(lastUrl(fetchMock).search).toBe("");
  });

  it("omits undocumented Anikoto server names from the sources request", async () => {
    const fetchMock = stubFetch({ data: { sources: [] } });
    await getAnikotoSources("ep1", { version: "sub", server: "not-a-documented-server" });
    const url = lastUrl(fetchMock);
    expect(url.searchParams.get("version")).toBe("sub");
    expect(url.searchParams.has("server")).toBe(false);
  });
});

describe("provider episodes", () => {
  it("loads Anipm episodes from its own route", async () => {
    const fetchMock = stubFetch({
      data: [{ episodeId: "8384-1", episodeNumber: 1, title: "The Journey's End" }],
    });

    const result = await getProviderAdapter("anipm").episodes("8384");

    expect(lastUrl(fetchMock).pathname).toBe("/api/anipm/anime/8384/episodes");
    expect(result.provider).toBe("anipm");
    expect(result.episodes[0].episodeId).toBe("8384-1");
  });

  it("loads AnimeHeaven episodes from the info response", async () => {
    const fetchMock = stubFetch({
      data: { id: "abc-$tk$", name: "Frieren" },
      providerEpisodes: [{ episodeId: "abc-$tk$-1", episodeNumber: 1 }],
    });

    const result = await getProviderAdapter("animeheaven").episodes("abc-$tk$");

    expect(lastUrl(fetchMock).pathname).toBe("/api/animeheaven/anime/abc-%24tk%24");
    expect(result.episodes).toHaveLength(1);
  });

  it("loads KickAssAnime episodes from the info response", async () => {
    const fetchMock = stubFetch({
      data: { id: "frieren-2d15", name: "Frieren" },
      providerEpisodes: [{ episodeId: "frieren-2d15$episode$ep-1-f897b3", episodeNumber: 1 }],
    });

    const result = await getProviderAdapter("kaa").episodes("frieren-2d15");

    expect(lastUrl(fetchMock).pathname).toBe("/api/kaa/anime/frieren-2d15");
    expect(result.episodes[0].episodeId).toContain("$episode$");
  });
});

describe("documented provider servers", () => {
  it("maps KickAssAnime's flat server array", async () => {
    const fetchMock = stubFetch({
      data: [
        { serverId: "https://krussdomi.com/player?id=1", serverName: "vidstreaming" },
        { serverId: "https://krussdomi.com/player?id=2", serverName: "birdstream" },
      ],
    });

    const servers = await getProviderAdapter("kaa").servers!(
      "slug$episode$ep-1",
      undefined
    );

    expect(lastUrl(fetchMock).pathname).toBe("/api/kaa/episode/slug%24episode%24ep-1/servers");
    expect(servers.sub.map((server) => server.serverName)).toEqual(["vidstreaming", "birdstream"]);
    expect(servers.sub[0].serverId).toContain("krussdomi");
    expect(servers.dub).toEqual([]);
  });

  it("reports which providers expose servers and versions", () => {
    expect(getProviderAdapter("anikoto").hasServers).toBe(true);
    expect(getProviderAdapter("kaa").hasServers).toBe(false);
    expect(getProviderAdapter("animeheaven").hasServers).toBe(false);
    expect(getProviderAdapter("kaa").versions).toEqual([]);
    expect(getProviderAdapter("anipm").versions).toEqual(["sub", "dub"]);
  });
});
