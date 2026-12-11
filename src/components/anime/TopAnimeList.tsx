import { useState } from "react";
import { Link } from "react-router-dom";
import { animePath, type Anime } from "@/lib/api";
import { PosterImage } from "@/components/ui/poster-image";

interface TopAnimeTab {
  key: string;
  label: string;
  animes: Anime[];
}

interface TopAnimeListProps {
  tabs: TopAnimeTab[];
  title?: string;
}

export default function TopAnimeList({ tabs, title = "Top 10" }: TopAnimeListProps) {
  const availableTabs = tabs.filter((tab) => tab.animes.length > 0);
  const [activeKey, setActiveKey] = useState(availableTabs[0]?.key ?? "");

  if (availableTabs.length === 0) return null;

  const activeTab = availableTabs.find((tab) => tab.key === activeKey) ?? availableTabs[0];

  return (
    <section className="py-8 md:py-10">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold tracking-tight md:text-xl">{title}</h2>
        {availableTabs.length > 1 && (
          <div
            role="tablist"
            aria-label={`${title} categories`}
            className="flex flex-wrap items-center gap-1 rounded-md border border-border/60 bg-card p-1"
          >
            {availableTabs.map((tab) => {
              const selected = activeTab.key === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveKey(tab.key)}
                  className={`rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                    selected
                      ? "bg-foreground text-background"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <ol
        role="tabpanel"
        className="grid grid-cols-1 gap-x-8 border-t border-border/60 sm:grid-cols-2"
      >
        {activeTab.animes.slice(0, 10).map((anime, index) => (
          <li key={anime.id} className="border-b border-border/60">
            <Link
              to={animePath(anime)}
              className="group flex items-center gap-4 py-3 transition-colors"
            >
              <span className="w-7 shrink-0 text-sm font-medium tabular-nums text-muted-foreground">
                {String(index + 1).padStart(2, "0")}
              </span>
              <div className="relative h-[62px] w-11 shrink-0 overflow-hidden rounded border border-border/60 bg-secondary">
                <PosterImage src={anime.poster} alt={anime.name} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="line-clamp-1 text-sm font-medium text-foreground">{anime.name}</p>
                <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">
                  {[anime.type, anime.year, anime.totalEpisodes ? `${anime.totalEpisodes} ep` : null]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              {anime.rating && (
                <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
                  {anime.rating}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
