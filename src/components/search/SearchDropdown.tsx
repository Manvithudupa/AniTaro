import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { animePath, searchAniList } from "@/lib/api";
import { kenjitsuKeys } from "@/lib/kenjitsu/queries";
import { PosterImage } from "@/components/ui/poster-image";

interface SearchDropdownProps {
  query: string;
  onSelect: () => void;
}

/**
 * Debounced suggestions. React Query keys the request by the search term and
 * aborts the previous signal, so an older response can never replace a newer one.
 */
export default function SearchDropdown({ query, onSelect }: SearchDropdownProps) {
  const trimmed = query.trim();
  const [debounced, setDebounced] = useState(trimmed);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(trimmed), 300);
    return () => window.clearTimeout(timer);
  }, [trimmed]);

  useEffect(() => {
    return () => {
      void queryClient.cancelQueries({ queryKey: kenjitsuKeys.anilistSuggestions(debounced) });
    };
  }, [debounced, queryClient]);

  const enabled = debounced.length >= 2;
  const { data: suggestions = [], isFetching, isError } = useQuery({
    queryKey: kenjitsuKeys.anilistSuggestions(debounced),
    queryFn: ({ signal }) => searchAniList(debounced, 1, signal),
    enabled,
    staleTime: 60_000,
    retry: 0,
    select: (result) => result.items,
  });

  if (trimmed.length < 2) {
    return (
      <p className="px-3 py-8 text-center text-sm text-muted-foreground">
        Search by title. Suggestions appear after two characters.
      </p>
    );
  }

  if (debounced !== trimmed || (enabled && isFetching)) {
    return (
      <div className="flex items-center justify-center gap-2 px-3 py-8 text-sm text-muted-foreground" role="status">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        Searching…
      </div>
    );
  }

  if (isError) {
    return (
      <div className="px-3 py-8 text-center text-sm text-muted-foreground">
        Search is unavailable right now. Check your connection and try again.
      </div>
    );
  }

  if (suggestions.length === 0) {
    return (
      <p className="px-3 py-8 text-center text-sm text-muted-foreground">
        No titles match “{trimmed}”.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-border/60" aria-label="Search suggestions">
      {suggestions.slice(0, 6).map((anime) => (
        <li key={anime.id}>
          <Link
            to={animePath(anime)}
            onClick={onSelect}
            className="flex items-center gap-3 rounded px-2 py-2 transition-colors hover:bg-secondary/60"
          >
            <span className="h-14 w-10 shrink-0 overflow-hidden rounded border border-border/60 bg-secondary">
              <PosterImage src={anime.poster} alt="" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-foreground">
                {anime.name}
              </span>
              <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                {[anime.type, anime.year, anime.totalEpisodes ? `${anime.totalEpisodes} ep` : null]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
          </Link>
        </li>
      ))}
      <li>
        <button
          type="button"
          onClick={() => {
            onSelect();
            navigate(`/search?q=${encodeURIComponent(trimmed)}`);
          }}
          className="w-full px-3 py-3 text-left text-xs text-muted-foreground hover:text-foreground"
        >
          See all results for “{trimmed}”
        </button>
      </li>
    </ul>
  );
}
