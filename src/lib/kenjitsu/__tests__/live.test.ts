// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  getAniListAiringSchedule,
  getAniListAnime,
  getAniListMappings,
  searchAniList,
  toScheduleDate,
} from "../anilist";
import { getProviderAdapter } from "../providers";

/**
 * Live smoke tests against https://kenjitsu.vercel.app.
 * Opt in with: KENJITSU_LIVE=1 npm run test
 */
const live = process.env.KENJITSU_LIVE === "1";

describe.skipIf(!live)("Kenjitsu live AniList flow", () => {
  it("resolves an AniList title to a provider and loads episodes and sources", async () => {
    const search = await searchAniList("frieren", 1);
    expect(search.items.length).toBeGreaterThan(0);

    const anime = search.items[0];
    const details = await getAniListAnime(anime.id);
    expect(details.stats.totalEpisodes ?? 0).toBeGreaterThan(0);
    expect(details.moreInfo.genres.length).toBeGreaterThan(0);

    const mappings = await getAniListMappings(anime.id);
    expect(mappings.length).toBeGreaterThan(0);

    const anikoto = mappings.find((mapping) => mapping.provider === "anikoto");
    expect(anikoto).toBeDefined();

    const adapter = getProviderAdapter("anikoto");
    const episodes = await adapter.episodes(anikoto!.id);
    expect(episodes.episodes.length).toBeGreaterThan(0);

    const episodeId = episodes.episodes[0].episodeId;
    const servers = await adapter.servers!(episodeId);
    expect(Array.isArray(servers.sub)).toBe(true);

    const sources = await adapter.sources(episodeId, { version: "sub" });
    expect(sources.sources.length).toBeGreaterThan(0);
    expect(sources.sources.some((source) => source.type === "hls")).toBe(true);
  }, 90_000);

  it("loads the AniList airing schedule for today", async () => {
    const schedule = await getAniListAiringSchedule(toScheduleDate(), 1);
    expect(Array.isArray(schedule.items)).toBe(true);
    expect(schedule.currentPage).toBe(1);
  }, 60_000);
});
