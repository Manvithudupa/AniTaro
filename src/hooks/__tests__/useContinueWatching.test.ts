import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getContinueWatching,
  getContinueWatchingForAnime,
  removeContinueWatching,
  setContinueWatching,
  type ContinueWatchingEntry,
} from "../useContinueWatching";

const STORAGE_KEY = "continue_watching_v2";

const entry: ContinueWatchingEntry = {
  provider: "anikoto",
  animeId: "154587",
  animeName: "Frieren",
  animePoster: "https://cdn/frieren.jpg",
  episodeId: "ep-1",
  episodeNumber: 1,
  timestamp: 1,
};

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe("continue watching storage", () => {
  it("round-trips a valid entry and keeps one row per title", () => {
    setContinueWatching(entry);
    setContinueWatching({ ...entry, episodeId: "ep-2", episodeNumber: 2, provider: "kaa" });

    const stored = getContinueWatching();
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ episodeId: "ep-2", provider: "kaa" });
  });

  it("returns an empty list for malformed JSON", () => {
    window.localStorage.setItem(STORAGE_KEY, "{not json");
    expect(getContinueWatching()).toEqual([]);
  });

  it("discards entries with an invalid provider or empty episode ID", () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([
        { ...entry, provider: "not-a-provider" },
        { ...entry, animeId: "154588", episodeId: "" },
        { ...entry, animeId: "154589", episodeId: "ep-3" },
      ])
    );

    expect(getContinueWatching().map((item) => item.animeId)).toEqual(["154589"]);
  });

  it("survives blocked storage without throwing", () => {
    vi.spyOn(window.localStorage, "getItem").mockImplementation(() => {
      throw new Error("storage blocked");
    });
    vi.spyOn(window.localStorage, "setItem").mockImplementation(() => {
      throw new Error("storage blocked");
    });

    expect(() => getContinueWatching()).not.toThrow();
    expect(getContinueWatching()).toEqual([]);
    expect(() => setContinueWatching(entry)).not.toThrow();
    expect(() => removeContinueWatching(entry.animeId)).not.toThrow();
  });

  it("never writes an unusable entry", () => {
    setContinueWatching({ ...entry, episodeId: "" });
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("looks up and removes a stored title", () => {
    setContinueWatching(entry);
    expect(getContinueWatchingForAnime("154587")?.episodeId).toBe("ep-1");
    expect(getContinueWatchingForAnime("not-an-id")).toBeNull();

    removeContinueWatching("154587");
    expect(getContinueWatching()).toEqual([]);
  });
});
