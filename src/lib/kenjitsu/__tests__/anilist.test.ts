import { afterEach, describe, expect, it, vi } from "vitest";
import {
  formatSeasonLabel,
  getAniListAnime,
  getAniListHome,
  getAniListMapping,
  getAniListMappings,
  getCurrentAniListSeason,
  normalizeAniListAnime,
  searchAniList,
  toScheduleDate,
} from "../anilist";

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
    json: async () => body,
  } as unknown as Response;
}

function stubFetch(handler: (url: URL) => Response) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => handler(new URL(String(input))));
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

const media = {
  id: 154587,
  malId: 52991,
  title: { romaji: "Sousou no Frieren", english: "Frieren: Beyond Journey's End", native: "葬送のフリーレン" },
  image: "https://cdn/frieren.jpg",
  bannerImage: "https://cdn/frieren-banner.jpg",
  format: "TV",
  status: "FINISHED",
  season: "FALL",
  seasonYear: 2023,
  duration: 24,
  episodes: 28,
  score: 90,
  genres: ["Adventure", "Drama", "Fantasy"],
  synopsis: "<p>A story about an elf mage.</p>",
  releaseDate: "September 29, 2023",
  endDate: "March 22, 2024",
  studio: "Madhouse",
  producers: ["Toho"],
  synonyms: ["Frieren at the Funeral"],
  nextAiringEpisode: { episode: 24, airingAt: 1796916360 },
};

describe("AniList normalisation", () => {
  it("maps AniList fields onto the card model without inventing values", () => {
    const anime = normalizeAniListAnime(media);

    expect(anime).toMatchObject({
      id: "154587",
      name: "Frieren: Beyond Journey's End",
      poster: "https://cdn/frieren.jpg",
      banner: "https://cdn/frieren-banner.jpg",
      rating: "90",
      score: 90,
      totalEpisodes: 28,
      type: "TV",
      year: 2023,
      status: "FINISHED",
    });
    expect(anime.episodes).toEqual({ sub: 28 });
    expect(anime.duration).toBe("24 min");
    expect(anime.nextAiringEpisode).toEqual({ episode: 24, airingAt: 1796916360 });
  });

  it("tolerates a payload with only an id", () => {
    const anime = normalizeAniListAnime({ id: 1 });
    expect(anime.id).toBe("1");
    expect(anime.name).toBe("Unknown title");
    expect(anime.poster).toBe("");
    expect(anime.episodes).toBeUndefined();
    expect(anime.score).toBeUndefined();
  });

  it("derives the current season from the date", () => {
    expect(getCurrentAniListSeason(new Date("2026-01-15"))).toEqual({ season: "WINTER", year: 2026 });
    expect(getCurrentAniListSeason(new Date("2026-04-01"))).toEqual({ season: "SPRING", year: 2026 });
    expect(getCurrentAniListSeason(new Date("2026-07-01"))).toEqual({ season: "SUMMER", year: 2026 });
    expect(getCurrentAniListSeason(new Date("2026-12-10"))).toEqual({ season: "FALL", year: 2026 });
    expect(formatSeasonLabel("FALL", 2026)).toBe("Fall 2026");
    expect(toScheduleDate(new Date(2026, 11, 10))).toBe("2026-12-10");
  });
});

describe("AniList lists", () => {
  it("searches with the query and page and keeps pagination", async () => {
    const fetchMock = stubFetch(() =>
      jsonResponse({
        data: [media],
        currentPage: 1,
        hasNextPage: true,
        lastPage: 3,
      })
    );

    const result = await searchAniList("frieren", 1);
    const url = lastUrl(fetchMock);

    expect(url.pathname).toBe("/api/anilist/anime/search");
    expect(url.searchParams.get("q")).toBe("frieren");
    expect(url.searchParams.get("page")).toBe("1");
    expect(result.items[0].id).toBe("154587");
    expect(result.hasNextPage).toBe(true);
    expect(result.lastPage).toBe(3);
  });

  it("loads details, including studio and episode count", async () => {
    stubFetch(() => jsonResponse({ data: media }));
    const details = await getAniListAnime("154587");

    expect(details.id).toBe("154587");
    expect(details.stats.totalEpisodes).toBe(28);
    expect(details.moreInfo.studio).toBe("Madhouse");
    expect(details.moreInfo.genres).toEqual(["Adventure", "Drama", "Fantasy"]);
    expect(details.moreInfo.season).toBe("FALL");
  });

  it("builds home sections from AniList responses", async () => {
    stubFetch(() =>
      jsonResponse({
        data: [media],
        currentPage: 1,
        hasNextPage: false,
        lastPage: 1,
      })
    );

    const home = await getAniListHome();

    expect(home.spotlightAnimes).toHaveLength(1);
    expect(home.spotlightAnimes[0]).toMatchObject({
      id: "154587",
      rank: 1,
      description: "<p>A story about an elf mage.</p>",
    });
    expect(home.trending[0].id).toBe("154587");
    expect(home.popular).toHaveLength(1);
    expect(home.topRated).toHaveLength(1);
    expect(home.thisSeason).toHaveLength(1);
    expect(home.upcoming).toHaveLength(1);
    expect(home.airingToday).toHaveLength(1);
    expect(home.seasonLabel).toMatch(/(Winter|Spring|Summer|Fall) \d{4}/);
    expect(home.failedSections).toEqual([]);
  });

  it("requests each home section once and keeps partial results when one fails", async () => {
    const fetchMock = stubFetch((url) => {
      if (url.pathname.includes("/top/popular")) {
        return jsonResponse({ error: "upstream unavailable" }, 500);
      }
      return jsonResponse({
        data: [media],
        currentPage: 1,
        hasNextPage: false,
        lastPage: 1,
      });
    });

    const home = await getAniListHome();
    const requestedPaths = fetchMock.mock.calls.map((call) =>
      new URL(String(call[0])).pathname
    );

    expect(new Set(requestedPaths).size).toBe(7);
    // The failing section is retried once by the shared client; nothing else is duplicated.
    expect(requestedPaths.filter((path) => path.includes("/top/popular"))).toHaveLength(2);
    expect(home.popular).toEqual([]);
    expect(home.trending).toHaveLength(1);
    expect(home.failedSections).toEqual(["popular"]);
  });
});

describe("AniList mappings", () => {
  it("normalises the provider ID and uses the documented provider name", async () => {
    const fetchMock = stubFetch(() =>
      jsonResponse({
        data: media,
        provider: {
          id: "frieren-beyond-journey-s-end-c6fbj",
          name: "Frieren: Beyond Journey's End",
          romaji: "Sousou no Frieren",
          provider: "anikoto",
          score: null,
        },
      })
    );

    const mapping = await getAniListMapping("154587", "anikoto");
    const url = lastUrl(fetchMock);

    expect(url.pathname).toBe("/api/anilist/anime/154587/mappings");
    expect(url.searchParams.get("provider")).toBe("anikoto");
    expect(mapping).toEqual({
      provider: "anikoto",
      id: "frieren-beyond-journey-s-end-c6fbj",
      name: "Frieren: Beyond Journey's End",
      romaji: "Sousou no Frieren",
    });
  });

  it("sends kickassanime for the KAA adapter", async () => {
    const fetchMock = stubFetch(() => jsonResponse({ error: "No matching" }, 404));
    await getAniListMapping("20", "kaa");
    expect(lastUrl(fetchMock).searchParams.get("provider")).toBe("kickassanime");
  });

  it("treats a 404 as 'this provider has no match', not an error", async () => {
    stubFetch(() => jsonResponse({ error: "No matching AnimeHeaven entry found." }, 404));
    await expect(getAniListMapping("154587", "animeheaven")).resolves.toBeNull();
  });

  it("returns every available mapping in preference order", async () => {
    stubFetch((url) => {
      const provider = url.searchParams.get("provider");
      if (provider === "anikoto") {
        return jsonResponse({ data: media, provider: { id: "anikoto-id", name: "Anikoto title", provider: "anikoto" } });
      }
      if (provider === "anipm") {
        return jsonResponse({ data: media, provider: { id: 6351, name: "Anipm title", provider: "anipm" } });
      }
      return jsonResponse({ error: "No matching entry found." }, 404);
    });

    const mappings = await getAniListMappings("154587");

    expect(mappings.map((mapping) => mapping.provider)).toEqual(["anikoto", "anipm"]);
    expect(mappings[1].id).toBe("6351");
  });

  it("returns an empty list when no provider maps the title", async () => {
    stubFetch(() => jsonResponse({ error: "No matching entry found." }, 404));
    await expect(getAniListMappings("999999999")).resolves.toEqual([]);
  });
});
