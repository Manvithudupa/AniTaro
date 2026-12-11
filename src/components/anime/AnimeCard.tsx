import { Link } from "react-router-dom";
import { Play, Star } from "lucide-react";
import { animePath, type Anime } from "@/lib/api";
import { PosterImage } from "@/components/ui/poster-image";

interface AnimeCardProps {
  anime: Anime;
  /** Shown as a two-digit rank badge when provided. */
  rank?: number;
}

export default function AnimeCard({ anime, rank }: AnimeCardProps) {
  return (
    <Link to={animePath(anime)} className="group block min-w-0">
      <div className="relative aspect-[2/3] overflow-hidden rounded-md border border-border/60 bg-secondary">
        <PosterImage
          src={anime.poster}
          alt={anime.name}
          className="transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        />

        {typeof rank === "number" && (
          <span className="absolute left-2 top-2 rounded bg-background/90 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-foreground">
            {String(rank).padStart(2, "0")}
          </span>
        )}

        {anime.rating && (
          <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded bg-background/90 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-foreground">
            <Star className="h-3 w-3 fill-current" aria-hidden="true" />
            {anime.rating}
          </span>
        )}

        <div className="pointer-events-none absolute inset-0 flex items-end bg-gradient-to-t from-black/75 via-black/0 to-black/0 p-3 opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-white">
            <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            View title
          </span>
        </div>
      </div>

      <div className="mt-2.5 min-w-0">
        <h3 className="line-clamp-2 text-sm font-medium leading-snug text-foreground">
          {anime.name}
        </h3>
        <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
          {anime.type && <span>{anime.type}</span>}
          {anime.year && <span>· {anime.year}</span>}
          {typeof anime.totalEpisodes === "number" && anime.totalEpisodes > 0 && (
            <span>· {anime.totalEpisodes} ep</span>
          )}
        </p>
      </div>
    </Link>
  );
}
