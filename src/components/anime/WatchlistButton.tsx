import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Eye,
  Loader2,
  Plus,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useWatchlist, type WatchlistStatus } from "@/hooks/useWatchlist";
import { useAuth } from "@/hooks/auth-context";

interface WatchlistButtonProps {
  animeId: string;
  animeName: string;
  animePoster: string | null;
  variant?: "default" | "icon";
}

const STATUS_OPTIONS: { value: WatchlistStatus; label: string; icon: typeof Eye }[] = [
  { value: "watching", label: "Watching", icon: Eye },
  { value: "completed", label: "Completed", icon: CheckCircle2 },
  { value: "plan_to_watch", label: "Plan to watch", icon: Clock },
  { value: "dropped", label: "Dropped", icon: XCircle },
];

export default function WatchlistButton({
  animeId,
  animeName,
  animePoster,
  variant = "default",
}: WatchlistButtonProps) {
  const { user } = useAuth();
  const { getWatchlistStatus, addToWatchlist, removeFromWatchlist } = useWatchlist();
  const navigate = useNavigate();
  const [pending, setPending] = useState(false);

  const status = getWatchlistStatus(animeId);
  const currentOption = status ? STATUS_OPTIONS.find((option) => option.value === status) : null;

  const handleSelect = async (nextStatus: WatchlistStatus) => {
    if (pending) return;
    setPending(true);
    try {
      if (status === nextStatus) {
        await removeFromWatchlist(animeId);
      } else {
        await addToWatchlist(animeId, animeName, animePoster, nextStatus);
      }
    } finally {
      setPending(false);
    }
  };

  if (!user) {
    return (
      <Button
        variant="outline"
        size={variant === "icon" ? "icon" : "default"}
        className={variant === "icon" ? "shrink-0" : "gap-2"}
        onClick={() => navigate("/login")}
        aria-label="Sign in to add this anime to your watchlist"
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        {variant === "default" && "Add to list"}
      </Button>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant={status ? "secondary" : "outline"}
          size={variant === "icon" ? "icon" : "default"}
          className={variant === "icon" ? "shrink-0" : "gap-2"}
          disabled={pending}
          aria-label={status ? `Watchlist status: ${currentOption?.label}` : "Add to watchlist"}
        >
          {pending ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : status ? (
            <Check className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Plus className="h-4 w-4" aria-hidden="true" />
          )}
          {variant === "default" && (
            <>
              <span>{currentOption?.label ?? "Add to list"}</span>
              <ChevronDown className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            </>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-48">
        {STATUS_OPTIONS.map((option) => (
          <DropdownMenuItem
            key={option.value}
            onClick={() => handleSelect(option.value)}
            disabled={pending}
            className="cursor-pointer"
          >
            <option.icon className="mr-2 h-4 w-4" aria-hidden="true" />
            {option.label}
            {status === option.value && (
              <Check className="ml-auto h-4 w-4" aria-hidden="true" />
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
