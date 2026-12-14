import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import Header from "@/components/layout/Header";
import { SiteFooter } from "@/components/layout/SiteFooter";
import AnimeCard from "@/components/anime/AnimeCard";
import { POSTER_GRID } from "@/components/anime/AnimeSection";
import { SkeletonGrid } from "@/components/ui/skeleton-card";
import { ErrorState } from "@/components/ui/error-state";
import { EmptyState } from "@/components/ui/empty-state";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  describeKenjitsuError,
  parsePage,
  searchAniList,
  shouldRetryRequest,
} from "@/lib/api";
import { kenjitsuKeys } from "@/lib/kenjitsu/queries";

export default function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  // Bound the query so a hand-edited URL cannot trigger an oversized request.
  const query = (searchParams.get("q") ?? "").trim().slice(0, 100);
  const page = parsePage(searchParams.get("page"));
  const [searchQuery, setSearchQuery] = useState(query);

  useEffect(() => {
    setSearchQuery(query);
  }, [query]);

  const { data, isFetching, error, refetch } = useQuery({
    queryKey: kenjitsuKeys.anilistSearch(query, page),
    queryFn: ({ signal }) => searchAniList(query, page, signal),
    enabled: query.length > 0,
    retry: shouldRetryRequest,
  });

  const updateParams = (updates: Record<string, string | null>) => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      for (const [key, value] of Object.entries(updates)) {
        if (value === null || value === "") next.delete(key);
        else next.set(key, value);
      }
      return next;
    });
  };

  const handleSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    updateParams({ q: trimmed, page: "1" });
  };

  const changePage = (nextPage: number) => {
    updateParams({ page: String(nextPage) });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const results = data?.items ?? [];

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="shell py-10 md:py-14">
        <div className="max-w-2xl">
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Search</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Find titles from the AniList catalog.
          </p>

          <form onSubmit={handleSearch} className="mt-6 flex flex-col gap-2 sm:flex-row" role="search">
            <div className="relative flex-1">
              <Search
                className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search by title"
                aria-label="Search by title"
                className="pl-9"
              />
            </div>
            <Button type="submit">Search</Button>
          </form>
        </div>

        <div className="mt-10">
          {query && !error && (
            <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-sm text-muted-foreground">
                {isFetching ? "Searching…" : `${results.length} results for “${query}”`}
              </p>
              {data?.hasNextPage && !isFetching && (
                <p className="text-xs text-muted-foreground">Page {data.currentPage}</p>
              )}
            </div>
          )}

          {error ? (
            <ErrorState
              title="Search failed"
              message={describeKenjitsuError(error)}
              onRetry={() => refetch()}
              showHomeLink={false}
            />
          ) : isFetching ? (
            <SkeletonGrid count={12} />
          ) : results.length > 0 ? (
            <>
              <div className={POSTER_GRID}>
                {results.map((anime) => (
                  <AnimeCard key={anime.id} anime={anime} />
                ))}
              </div>

              <PaginationBar
                page={page}
                currentPage={data?.currentPage}
                lastPage={data?.lastPage}
                hasNextPage={data?.hasNextPage}
                onChange={changePage}
              />
            </>
          ) : query ? (
            <EmptyState
              icon={Search}
              title={`No results for “${query}”`}
              description="Check the spelling or try a shorter title."
              action={
                <Button
                  variant="outline"
                  onClick={() => updateParams({ q: null, page: null })}
                >
                  Clear search
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={Search}
              title="Search the catalog"
              description="Enter a title above to find anime, then open a title to start watching."
            />
          )}
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
