import { cn } from "@/lib/utils";

const GRID = "grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6";

export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div className={cn("space-y-3", className)} aria-hidden="true">
      <div className="aspect-[2/3] w-full shimmer rounded-md" />
      <div className="space-y-2">
        <div className="h-3.5 w-4/5 shimmer rounded" />
        <div className="h-3 w-1/2 shimmer rounded" />
      </div>
    </div>
  );
}

export function SkeletonGrid({ count = 12 }: { count?: number }) {
  return (
    <div className={GRID} aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <SkeletonCard key={index} />
      ))}
    </div>
  );
}

export function SkeletonSpotlight() {
  return (
    <div className="relative min-h-[560px] overflow-hidden border-b border-border/60 bg-card/30 md:min-h-[620px]" aria-hidden="true">
      <div className="shell flex min-h-[560px] items-end pb-12 pt-24 md:min-h-[620px]">
        <div className="w-full max-w-xl space-y-5">
          <div className="h-3 w-28 shimmer rounded" />
          <div className="space-y-3">
            <div className="h-10 w-4/5 shimmer rounded" />
            <div className="h-10 w-3/5 shimmer rounded" />
          </div>
          <div className="h-3.5 w-56 shimmer rounded" />
          <div className="space-y-2">
            <div className="h-3.5 w-full shimmer rounded" />
            <div className="h-3.5 w-4/5 shimmer rounded" />
          </div>
          <div className="flex gap-3 pt-2">
            <div className="h-11 w-32 shimmer rounded-md" />
            <div className="h-11 w-28 shimmer rounded-md" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function SkeletonSection() {
  return (
    <section className="py-10" aria-hidden="true">
      <div className="mb-6 flex items-end justify-between">
        <div className="space-y-2">
          <div className="h-6 w-40 shimmer rounded" />
          <div className="h-3.5 w-24 shimmer rounded" />
        </div>
        <div className="h-3.5 w-16 shimmer rounded" />
      </div>
      <SkeletonGrid count={6} />
    </section>
  );
}

export function SkeletonDetails() {
  return (
    <div aria-hidden="true">
      <div className="h-[300px] w-full shimmer md:h-[420px]" />
      <div className="shell -mt-28 space-y-10 pb-16 md:-mt-40">
        <div className="flex flex-col gap-8 md:flex-row">
          <div className="mx-auto w-44 shrink-0 sm:w-52 md:mx-0 md:w-64">
            <div className="aspect-[2/3] w-full shimmer rounded-lg" />
            <div className="mt-4 h-11 w-full shimmer rounded-md" />
          </div>
          <div className="max-w-2xl flex-1 space-y-5 pt-0 md:pt-24">
            <div className="h-9 w-3/4 shimmer rounded" />
            <div className="h-4 w-1/2 shimmer rounded" />
            <div className="h-4 w-2/3 shimmer rounded" />
            <div className="space-y-2">
              <div className="h-3.5 w-full shimmer rounded" />
              <div className="h-3.5 w-5/6 shimmer rounded" />
              <div className="h-3.5 w-4/6 shimmer rounded" />
            </div>
            <div className="h-10 w-36 shimmer rounded-md" />
          </div>
        </div>
        <div className="space-y-4">
          <div className="h-9 w-64 shimmer rounded" />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, index) => (
              <div key={index} className="h-16 shimmer rounded-md" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function SkeletonWatch() {
  return (
    <div className="shell grid grid-cols-1 gap-6 py-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:py-8" aria-hidden="true">
      <div className="space-y-4">
        <div className="h-3.5 w-48 shimmer rounded" />
        <div className="aspect-video w-full shimmer rounded-lg" />
        <div className="flex items-center justify-between">
          <div className="h-10 w-28 shimmer rounded-md" />
          <div className="h-3.5 w-24 shimmer rounded" />
          <div className="h-10 w-28 shimmer rounded-md" />
        </div>
        <div className="h-36 w-full shimmer rounded-lg" />
      </div>
      <div className="space-y-4">
        <div className="h-6 w-28 shimmer rounded" />
        <div className="h-11 w-full shimmer rounded-md" />
        <div className="space-y-2">
          {Array.from({ length: 7 }).map((_, index) => (
            <div key={index} className="h-14 w-full shimmer rounded-md" />
          ))}
        </div>
      </div>
    </div>
  );
}
