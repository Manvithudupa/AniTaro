import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

interface PaginationBarProps {
  page: number;
  currentPage?: number;
  lastPage?: number | null;
  hasNextPage?: boolean;
  onChange: (page: number) => void;
}

export function PaginationBar({
  page,
  currentPage,
  lastPage,
  hasNextPage,
  onChange,
}: PaginationBarProps) {
  return (
    <nav
      aria-label="Pagination"
      className="mt-10 flex flex-wrap items-center justify-center gap-4 border-t border-border/60 pt-8"
    >
      <Button variant="outline" onClick={() => onChange(page - 1)} disabled={page <= 1}>
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        Previous
      </Button>
      <span className="min-w-[7rem] text-center text-sm text-muted-foreground">
        Page {currentPage ?? page}
        {lastPage ? ` of ${lastPage}` : ""}
      </span>
      <Button variant="outline" onClick={() => onChange(page + 1)} disabled={!hasNextPage}>
        Next
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </Button>
    </nav>
  );
}
