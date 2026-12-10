import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import Header from "@/components/layout/Header";
import AnimeCard from "@/components/anime/AnimeCard";
import { SkeletonCard } from "@/components/ui/skeleton-card";
import { ErrorState } from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, ChevronLeft, ChevronRight } from "lucide-react";
import { describeKenjitsuError, parsePage, searchAniList } from "@/lib/api";
import { kenjitsuKeys } from "@/lib/kenjitsu/queries";

export default function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.get("q")?.trim() ?? "";
  const page = parsePage(searchParams.get("page"));

  const [searchQuery, setSearchQuery] = useState(query);

  useEffect(() => {
    setSearchQuery(query);
  }, [query]);

  const { data, isFetching, error, refetch } = useQuery({
    queryKey: kenjitsuKeys.anilistSearch(query, page),
    queryFn: ({ signal }) => searchAniList(query, page, signal),
    enabled: query.length > 0,
    retry: 1,
  });

  const updateParams = (updates: Record<string, string | null>) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const [key, value] of Object.entries(updates)) {
        if (value === null || value === "") next.delete(key);
        else next.set(key, value);
      }
      return next;
    });
  };

  const handleSearch = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    updateParams({ q: trimmed, page: "1" });
  };

  const changePage = (newPage: number) => {
    updateParams({ page: String(newPage) });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const results = data?.items ?? [];

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="pt-24 pb-16">
        <div className="container mx-auto px-4">
          <div className="mb-8">
            <h1 className="text-3xl font-bold mb-4">Search Anime</h1>
            <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2 max-w-2xl">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                <Input
                  type="text"
                  placeholder="Search for anime..."
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  className="pl-10 h-12 bg-muted/50"
                />
              </div>
              <Button type="submit" size="lg">
                Search
              </Button>
            </form>
          </div>

          {query && !error && (
            <p className="text-muted-foreground mb-4">
              {isFetching
                ? "Searching..."
                : results.length
                  ? `Found results for "${query}"`
                  : `No results for "${query}"`}
            </p>
          )}

          {error ? (
            <ErrorState
              title="Search failed"
              message={describeKenjitsuError(error)}
              onRetry={() => refetch()}
              showHomeLink={false}
            />
          ) : isFetching ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
              {Array.from({ length: 12 }).map((_, index) => (
                <SkeletonCard key={index} />
              ))}
            </div>
          ) : results.length > 0 ? (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                {results.map((anime, index) => (
                  <AnimeCard key={anime.id} anime={anime} index={index} />
                ))}
              </div>

              <div className="flex items-center justify-center gap-4 mt-8">
                <Button variant="outline" onClick={() => changePage(page - 1)} disabled={page <= 1}>
                  <ChevronLeft className="w-4 h-4 mr-1" />
                  Previous
                </Button>
                <span className="text-sm text-muted-foreground">
                  Page {data?.currentPage ?? page}
                  {data?.lastPage ? ` of ${data.lastPage}` : ""}
                </span>
                <Button
                  variant="outline"
                  onClick={() => changePage(page + 1)}
                  disabled={!data?.hasNextPage}
                >
                  Next
                  <ChevronRight className="w-4 h-4 ml-1" />
                </Button>
              </div>
            </>
          ) : query ? (
            <div className="text-center py-16">
              <p className="text-lg text-muted-foreground">No anime found matching your search.</p>
              <p className="text-sm text-muted-foreground mt-2">Try different keywords.</p>
            </div>
          ) : (
            <div className="text-center py-16">
              <p className="text-lg text-muted-foreground">Enter a search term to find anime.</p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
