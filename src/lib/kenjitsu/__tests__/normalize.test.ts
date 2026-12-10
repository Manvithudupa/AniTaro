import { describe, expect, it } from "vitest";
import {
  animePath,
  normalizeRange,
  normalizeServer,
  normalizeServers,
  normalizeSource,
  normalizeSources,
  normalizeSubtitle,
  resolveSelectedServer,
  selectPlayableSource,
  watchPath,
} from "../normalize";

describe("server and source selection", () => {
  it("normalises servers and drops entries without a name", () => {
    const servers = normalizeServers([
      { serverId: 323, serverName: "hd-2" },
      { serverId: 1, serverName: "" },
      null as never,
    ]);
    expect(servers).toEqual([{ serverName: "hd-2", serverId: "323", mediaId: undefined }]);
    expect(normalizeServer({ serverName: undefined })).toBeNull();
  });

  it("keeps a still-valid preferred server, otherwise picks the first returned", () => {
    const servers = [
      { serverName: "hd-2", serverId: "323" },
      { serverName: "vidstream-2", serverId: "e54" },
    ];
    expect(resolveSelectedServer(servers, "vidstream-2")).toBe("vidstream-2");
    expect(resolveSelectedServer(servers, "gone")).toBe("hd-2");
    expect(resolveSelectedServer(servers)).toBe("hd-2");
    expect(resolveSelectedServer([])).toBeUndefined();
  });

  it("detects HLS sources from the type, isM3u8 or the URL", () => {
    expect(normalizeSource({ url: "https://x/master.m3u8?token=1", isM3u8: true })).toMatchObject({
      type: "hls",
      isM3u8: true,
    });
    expect(normalizeSource({ url: "https://x/episode.m3u8" })?.type).toBe("hls");
    expect(normalizeSource({ url: "https://x/episode.mp4", type: "mp4" })?.type).toBe("mp4");
    expect(normalizeSource({ url: "" })).toBeNull();
  });

  it("prefers HLS when a response contains several source types", () => {
    const sources = normalizeSources("anikoto", {
      data: {
        sources: [
          { url: "https://x/video.mp4", type: "mp4" },
          { url: "https://x/master.m3u8", type: "hls", isM3u8: true },
        ],
      },
    });
    expect(selectPlayableSource(sources)?.type).toBe("hls");
  });
});

describe("sources normalisation", () => {
  it("reads subtitles from either url/lang or file/label", () => {
    expect(normalizeSubtitle({ url: "https://x/sub.vtt", lang: "English", default: true })).toEqual({
      file: "https://x/sub.vtt",
      label: "English",
      kind: "captions",
      default: true,
    });
    expect(normalizeSubtitle({ file: "https://x/sub.vtt", label: "Spanish" })).toMatchObject({
      file: "https://x/sub.vtt",
      label: "Spanish",
    });
    expect(normalizeSubtitle({})).toBeNull();
  });

  it("treats zero-length intro/outro ranges as absent", () => {
    expect(normalizeRange({ start: 0, end: 0 })).toBeUndefined();
    expect(normalizeRange({ start: 10, end: 5 })).toBeUndefined();
    expect(normalizeRange({ start: 5, end: 90 })).toEqual({ start: 5, end: 90 });
  });

  it("keeps the API-provided referer and headers", () => {
    const result = normalizeSources("anikoto", {
      headers: { Referer: "https://megaplay.buzz/" },
      data: {
        sources: [{ url: "https://x/master.m3u8", isM3u8: true }],
        intro: { start: 0, end: 0 },
        outro: { start: 1280, end: 1369 },
        subtitles: [{ url: "https://x/sub.vtt", lang: "English", default: true }],
      },
    });
    expect(result.referer).toBe("https://megaplay.buzz/");
    expect(result.intro).toBeUndefined();
    expect(result.outro).toEqual({ start: 1280, end: 1369 });
    expect(result.subtitles).toHaveLength(1);
    expect(result.sources).toHaveLength(1);
  });

  it("returns empty collections when a provider omits optional fields", () => {
    const result = normalizeSources("anizone", { data: {} });
    expect(result.sources).toEqual([]);
    expect(result.subtitles).toEqual([]);
    expect(result.intro).toBeUndefined();
    expect(result.headers).toBeUndefined();
  });
});

describe("AniList-based routes", () => {
  it("builds details and watch paths from the AniList id only", () => {
    expect(animePath({ id: "154587" })).toBe("/anime/154587");
    expect(watchPath({ id: "154587" })).toBe("/watch/154587");
    expect(watchPath({ id: "154587" }, { provider: "anikoto", episodeId: "ep 1" })).toBe(
      "/watch/154587?provider=anikoto&ep=ep+1"
    );
  });

  it("encodes an id so it cannot escape the path", () => {
    expect(animePath({ id: "a/b?c" })).toBe("/anime/a%2Fb%3Fc");
  });
});
