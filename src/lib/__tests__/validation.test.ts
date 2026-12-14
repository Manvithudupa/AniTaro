import { describe, expect, it } from "vitest";
import {
  COMMENT_MAX_LENGTH,
  isSafeHttpUrl,
  isValidAniListId,
  isValidEpisodeId,
  isUuid,
  sanitizeCommentContent,
  sanitizeMentionIds,
  validateCommentImage,
} from "../validation";

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";

describe("route and comment validation", () => {
  it("accepts only positive AniList IDs", () => {
    expect(isValidAniListId("154587")).toBe(true);
    expect(isValidAniListId("0")).toBe(false);
    expect(isValidAniListId("-1")).toBe(false);
    expect(isValidAniListId("15/abc")).toBe(false);
    expect(isValidAniListId("")).toBe(false);
  });

  it("rejects empty or whitespace provider episode IDs", () => {
    expect(isValidEpisodeId("anikoto-ep-1")).toBe(true);
    expect(isValidEpisodeId("  ")).toBe(false);
    expect(isValidEpisodeId("ep 1")).toBe(false);
    expect(isValidEpisodeId("")).toBe(false);
  });

  it("recognises UUIDs and rejects arbitrary strings", () => {
    expect(isUuid(USER_A)).toBe(true);
    expect(isUuid("not-a-uuid")).toBe(false);
    expect(isUuid(null)).toBe(false);
  });

  it("normalises comment text and caps its length", () => {
    expect(sanitizeCommentContent("  hello\r\nworld  ")).toBe("hello\nworld");
    expect(sanitizeCommentContent("   ")).toBeNull();
    expect(sanitizeCommentContent("a\u0000b")).toBe("ab");
    expect(sanitizeCommentContent("x".repeat(COMMENT_MAX_LENGTH + 20))).toHaveLength(
      COMMENT_MAX_LENGTH
    );
  });

  it("dedupes mentions, drops invalid IDs and never mentions the author", () => {
    expect(
      sanitizeMentionIds([USER_A, USER_B, USER_B, USER_A, "bad", null], USER_A)
    ).toEqual([USER_B]);
    expect(sanitizeMentionIds(null)).toEqual([]);
  });

  it("validates attachment MIME types, sizes, and URLs", () => {
    const png = new File(["x"], "a.png", { type: "image/png" });
    const svg = new File(["x"], "a.svg", { type: "image/svg+xml" });
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "big.png", {
      type: "image/png",
    });

    expect(validateCommentImage(png)).toBeNull();
    expect(validateCommentImage(svg)).toMatch(/JPEG/);
    expect(validateCommentImage(big)).toMatch(/5 MB/);

    expect(isSafeHttpUrl("https://example.com/a.png")).toBe(true);
    expect(isSafeHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpUrl("not a url")).toBe(false);
  });
});
