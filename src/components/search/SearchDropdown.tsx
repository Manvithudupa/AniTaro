import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { animePath, searchAniList } from "@/lib/api";
import { kenjitsuKeys } from "@/lib/kenjitsu/queries";
import { Loader2 } from "lucide-react";

interface SearchDropdownProps {
  query: string;
  onSelect: () => void;
}

export default function SearchDropdown({ query, onSelect }: SearchDropdownProps) {
  const [debouncedQuery, setDebouncedQuery] = useState(query);
  const queryClient = useQueryClient();

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), 300);
    return () => clearTimeout(timer);
  }, [query]);

  // Cancel the previous suggestion request as soon as the debounced term changes.
  useEffect(() => {
    return () => {
      queryClient.cancelQueries({ queryKey: kenjitsuKeys.anilistSuggestions(debouncedQuery) });
    };
  }, [debouncedQuery, queryClient]);

  const { data: suggestions = [], isFetching } = useQuery({
    queryKey: kenjitsuKeys.anilistSuggestions(debouncedQuery),
    queryFn: ({ signal }) => searchAniList(debouncedQuery, 1, signal),
    enabled: debouncedQuery.trim().length >= 2,
    staleTime: 60_000,
    retry: 0,
    select: (result) => result.items,
  });

  if (isFetching) {
    return (
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -10 }}
        className="absolute top-full left-0 right-0 mt-2 p-4 bg-popover border border-border rounded-lg shadow-xl"
      >
        <div className="flex items-center justify-center">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      </motion.div>
    );
  }

  if (suggestions.length === 0) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      className="absolute top-full left-0 right-0 mt-2 bg-popover border border-border rounded-lg shadow-xl overflow-hidden max-h-96 overflow-y-auto"
    >
      {suggestions.slice(0, 6).map((anime) => (
        <Link
          key={anime.id}
          to={animePath(anime)}
          onClick={onSelect}
          className="flex items-center gap-3 p-3 hover:bg-muted transition-colors"
        >
          <img src={anime.poster} alt={anime.name} className="w-12 h-16 object-cover rounded" />
          <div className="flex-1 min-w-0">
            <h4 className="text-sm font-medium text-foreground line-clamp-1">{anime.name}</h4>
            {anime.jname && (
              <p className="text-xs text-muted-foreground line-clamp-1">{anime.jname}</p>
            )}
            <div className="flex items-center gap-2 mt-1">
              {anime.type && (
                <span className="text-xs px-1.5 py-0.5 bg-primary/20 text-primary rounded">{anime.type}</span>
              )}
              {anime.totalEpisodes && (
                <span className="text-xs text-muted-foreground">EP {anime.totalEpisodes}</span>
              )}
            </div>
          </div>
        </Link>
      ))}
    </motion.div>
  );
}
