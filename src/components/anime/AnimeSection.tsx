import AnimeCard from "./AnimeCard";
import { SectionHeader } from "@/components/layout/SectionHeader";
import type { Anime } from "@/lib/api";

interface AnimeSectionProps {
  title: string;
  description?: string;
  animes: Anime[];
  viewAllLink?: string;
  limit?: number;
}

export const POSTER_GRID =
  "grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6";

export default function AnimeSection({
  title,
  description,
  animes,
  viewAllLink,
  limit = 12,
}: AnimeSectionProps) {
  if (!animes || animes.length === 0) return null;

  return (
    <section className="py-8 md:py-10">
      <SectionHeader title={title} description={description} href={viewAllLink} />
      <div className={POSTER_GRID}>
        {animes.slice(0, limit).map((anime) => (
          <AnimeCard key={anime.id} anime={anime} />
        ))}
      </div>
    </section>
  );
}
