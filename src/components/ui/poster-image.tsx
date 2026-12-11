import { useEffect, useState } from "react";
import { ImageOff } from "lucide-react";
import { cn } from "@/lib/utils";

interface PosterImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  loading?: "lazy" | "eager";
  sizes?: string;
}

/**
 * Image with a deliberate fallback: no broken-image icon and no layout jump,
 * because the parent always owns the aspect ratio.
 */
export function PosterImage({ src, alt, className, loading = "lazy", sizes }: PosterImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const usable = typeof src === "string" && src.trim().length > 0 && !failed;

  if (!usable) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={cn(
          "flex h-full w-full items-center justify-center bg-secondary text-muted-foreground",
          className
        )}
      >
        <ImageOff className="h-6 w-6 opacity-50" aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      sizes={sizes}
      loading={loading}
      decoding="async"
      onError={() => setFailed(true)}
      className={cn("h-full w-full object-cover", className)}
    />
  );
}
