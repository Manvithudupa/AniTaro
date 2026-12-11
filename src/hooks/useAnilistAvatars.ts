import { useEffect, useState } from "react";

const ANILIST_QUERY = `
query {
  Page(page: 1, perPage: 20) {
    characters(sort: FAVOURITES_DESC) {
      image {
        medium
      }
    }
  }
}
`;

export function useAnilistAvatars() {
  const [avatars, setAvatars] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();

    const fetchAvatars = async () => {
      try {
        const response = await fetch("https://graphql.anilist.co", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query: ANILIST_QUERY }),
          signal: controller.signal,
        });

        if (!response.ok) return;

        const json = (await response.json()) as {
          data?: { Page?: { characters?: Array<{ image?: { medium?: string } }> } };
        };

        const urls = (json.data?.Page?.characters ?? [])
          .map((character) => character.image?.medium)
          .filter((url): url is string => typeof url === "string" && url.length > 0);

        if (!controller.signal.aborted) {
          setAvatars([...new Set(urls)]);
        }
      } catch {
        // Avatars are optional; the profile form still works without them.
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    fetchAvatars();

    return () => controller.abort();
  }, []);

  return { avatars, loading };
}
