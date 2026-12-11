import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, Info, Play, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PosterImage } from "@/components/ui/poster-image";
import { animePath, watchPath, type SpotlightAnime } from "@/lib/api";
import { stripHtml } from "@/lib/html";

interface SpotlightCarouselProps {
  animes: SpotlightAnime[];
}

const ROTATION_MS = 9000;

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  return reduced;
}

export default function SpotlightCarousel({ animes }: SpotlightCarouselProps) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const reducedMotion = usePrefersReducedMotion();

  const count = animes.length;
  const safeIndex = count > 0 ? Math.min(index, count - 1) : 0;
  const current = animes[safeIndex];

  const goTo = useCallback(
    (next: number) => {
      if (count === 0) return;
      setIndex((next + count) % count);
    },
    [count]
  );

  useEffect(() => {
    if (count <= 1 || paused || reducedMotion) return;
    const timer = window.setInterval(() => {
      setIndex((previous) => (previous + 1) % count);
    }, ROTATION_MS);
    return () => window.clearInterval(timer);
  }, [count, paused, reducedMotion]);

  if (!current) return null;

  const backdrop = current.banner || current.poster;
  const meta = [
    current.type,
    current.year ? String(current.year) : undefined,
    typeof current.totalEpisodes === "number" && current.totalEpisodes > 0
      ? `${current.totalEpisodes} episodes`
      : undefined,
  ].filter((value): value is string => Boolean(value));
  const description = stripHtml(current.description);

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Spotlight"
      className="relative isolate overflow-hidden border-b border-border/60"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setPaused(false);
        }
      }}
    >
      <div className="absolute inset-0">
        <PosterImage
          key={backdrop}
          src={backdrop}
          alt={`${current.name} backdrop`}
          loading="eager"
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/65 to-background/20" />
        <div className="absolute inset-0 bg-gradient-to-r from-background via-background/55 to-transparent" />
      </div>

      <div className="shell relative flex min-h-[560px] items-end pb-10 pt-24 md:min-h-[620px] md:pb-14">
        <div key={current.id} className="fade-in max-w-2xl">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs">
            <span className="uppercase tracking-[0.16em] text-muted-foreground">
              Spotlight · {String(safeIndex + 1).padStart(2, "0")}/{String(count).padStart(2, "0")}
            </span>
            {current.rating && (
              <span className="inline-flex items-center gap-1 text-muted-foreground">
                <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                {current.rating}
              </span>
            )}
          </div>

          <h1 className="mt-4 line-clamp-2 text-3xl font-semibold leading-[1.1] tracking-tight text-foreground sm:text-4xl lg:text-5xl">
            {current.name}
          </h1>

          {meta.length > 0 && (
            <p className="mt-4 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
              {meta.map((item, itemIndex) => (
                <span key={item} className="flex items-center gap-2">
                  {itemIndex > 0 && <span aria-hidden="true">·</span>}
                  {item}
                </span>
              ))}
            </p>
          )}

          {description && (
            <p className="mt-4 line-clamp-3 max-w-xl text-sm leading-relaxed text-muted-foreground">
              {description}
            </p>
          )}

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link to={watchPath(current)}>
              <Button className="gap-2">
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                Watch now
              </Button>
            </Link>
            <Link to={animePath(current)}>
              <Button variant="outline" className="gap-2">
                <Info className="h-4 w-4" aria-hidden="true" />
                Details
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {count > 1 && (
        <div className="shell relative flex items-center justify-between gap-4 pb-6">
          <div className="flex items-center gap-1.5" role="tablist" aria-label="Spotlight slides">
            {animes.map((anime, dotIndex) => (
              <button
                key={anime.id}
                type="button"
                role="tab"
                aria-selected={dotIndex === safeIndex}
                aria-label={`Show ${anime.name}`}
                onClick={() => goTo(dotIndex)}
                className={`h-1.5 rounded-full transition-colors ${
                  dotIndex === safeIndex
                    ? "w-6 bg-foreground"
                    : "w-1.5 bg-foreground/25 hover:bg-foreground/50"
                }`}
              />
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              onClick={() => goTo(safeIndex - 1)}
              aria-label="Previous spotlight"
              className="h-10 w-10 border-border/70 bg-background/60"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={() => goTo(safeIndex + 1)}
              aria-label="Next spotlight"
              className="h-10 w-10 border-border/70 bg-background/60"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
