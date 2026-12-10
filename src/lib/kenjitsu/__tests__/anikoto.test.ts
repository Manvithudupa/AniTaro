import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getAnikotoEpisodes,
  getAnikotoServers,
  getAnikotoSources,
} from "../anikoto";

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

function lastRequestedUrl(fetchMock: ReturnType<typeof vi.fn>): URL {
  return new URL(String(fetchMock.mock.calls.at(-1)?.[0]));
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Anikoto streaming adapter", () => {
  it("loads provider episodes for a mapped Anikoto ID", async () => {
    const fetchMock = stubFetch({
      data: { id: "frieren-beyond-journey-s-end-c6fbj", name: "Frieren", totalEpisodes: 2 },
      providerEpisodes: [
        { episodeId: "ep1", episodeNumber: 1, title: "The Journey's End", hasSub: true, hasDub: true },
        { episodeId: "ep2", episodeNumber: 2, hasSub: true },
      ],
    });

    const result = await getAnikotoEpisodes("frieren-beyond-journey-s-end-c6fbj");

    expect(lastRequestedUrl(fetchMock).pathname).toBe(
      "/api/anikoto/anime/frieren-beyond-journey-s-end-c6fbj"
    );
    expect(result.provider).toBe("anikoto");
    expect(result.totalEpisodes).toBe(2);
    expect(result.episodes[0]).toMatchObject({ episodeId: "ep1", number: 1, title: "The Journey's End" });
  });

  it("normalises server lists for each version", async () => {
    const fetchMock = stubFetch({
      data: {
        sub: [{ serverId: "323", serverName: "hd-2" }],
        dub: [{ serverId: "e54", serverName: "vidstream-2" }],
        raw: [],
        episodeNumber: 1,
      },
    });

    const servers = await getAnikotoServers("ep/1");

    expect(lastRequestedUrl(fetchMock).pathname).toBe("/api/anikoto/episode/ep%2F1/servers");
    expect(servers.sub).toEqual([{ serverName: "hd-2", serverId: "323", mediaId: undefined }]);
    expect(servers.dub[0].serverName).toBe("vidstream-2");
    expect(servers.raw).toEqual([]);
    expect(servers.episodeNo).toBe(1);
  });

  it("sends the exact version and server query parameters", async () => {
    const fetchMock = stubFetch({
      headers: { Referer: "https://megaplay.buzz/" },
      data: { sources: [{ url: "https://cdn/master.m3u8", isM3u8: true }] },
    });

    const sources = await getAnikotoSources(
      "abc/def+ghi=",
      { version: "sub", server: "vidstream-2" },
      undefined
    );
    const url = lastRequestedUrl(fetchMock);

    expect(url.pathname).toBe("/api/anikoto/sources/abc%2Fdef%2Bghi%3D");
    expect(url.searchParams.get("version")).toBe("sub");
    expect(url.searchParams.get("server")).toBe("vidstream-2");
    expect(sources.sources[0].type).toBe("hls");
    expect(sources.referer).toBe("https://megaplay.buzz/");
  });

  it("omits the server when none was selected, letting the API apply its default", async () => {
    const fetchMock = stubFetch({ data: { sources: [] } });
    await getAnikotoSources("ep1", { version: "dub" });
    const url = lastRequestedUrl(fetchMock);
    expect(url.searchParams.get("version")).toBe("dub");
    expect(url.searchParams.has("server")).toBe(false);
  });
});
