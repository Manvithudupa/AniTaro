import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./auth-context";
import { logDevError } from "@/lib/logger";

export type WatchlistStatus = "watching" | "completed" | "plan_to_watch" | "dropped";

export interface WatchlistItem {
  id: string;
  user_id: string;
  anime_id: string;
  anime_name: string;
  anime_poster: string | null;
  status: WatchlistStatus;
  created_at: string;
  updated_at: string;
}

export function useWatchlist() {
  const { user } = useAuth();
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mutatingRef = useRef(false);
  const [mutating, setMutating] = useState(false);

  const fetchWatchlist = useCallback(async () => {
    if (!user) {
      setWatchlist([]);
      setError(null);
      return;
    }

    setLoading(true);
    try {
      const { data, error: fetchError } = await supabase
        .from("watchlist")
        .select("*")
        .eq("user_id", user.id)
        .order("updated_at", { ascending: false });

      if (fetchError) {
        setError("Your watchlist could not be loaded.");
        return;
      }
      setError(null);
      setWatchlist((data as WatchlistItem[]) ?? []);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void fetchWatchlist();
  }, [fetchWatchlist]);

  const subscribeToAnime = async (animeId: string, animeName: string) => {
    if (!user) return;
    const { error: subscribeError } = await supabase
      .from("anime_subscriptions")
      .upsert(
        {
          user_id: user.id,
          anime_id: animeId,
          anime_name: animeName,
        },
        { onConflict: "user_id,anime_id" }
      );
    if (subscribeError) logDevError("Could not subscribe to anime", subscribeError);
  };

  const unsubscribeFromAnime = async (animeId: string) => {
    if (!user) return;
    const { error: unsubscribeError } = await supabase
      .from("anime_subscriptions")
      .delete()
      .eq("user_id", user.id)
      .eq("anime_id", animeId);
    if (unsubscribeError) logDevError("Could not unsubscribe from anime", unsubscribeError);
  };

  const withMutationGuard = async (operation: () => Promise<boolean>): Promise<boolean> => {
    if (mutatingRef.current) return false;
    mutatingRef.current = true;
    setMutating(true);
    try {
      return await operation();
    } finally {
      mutatingRef.current = false;
      setMutating(false);
    }
  };

  const addToWatchlist = async (
    animeId: string,
    animeName: string,
    animePoster: string | null,
    status: WatchlistStatus
  ) => {
    if (!user) {
      toast.error("Sign in to save titles.");
      return false;
    }

    return withMutationGuard(async () => {
      const { error: upsertError } = await supabase.from("watchlist").upsert(
        {
          user_id: user.id,
          anime_id: animeId,
          anime_name: animeName,
          anime_poster: animePoster,
          status,
        },
        { onConflict: "user_id,anime_id" }
      );

      if (upsertError) {
        toast.error("Could not update your watchlist.");
        return false;
      }

      toast.success(`Saved as ${status.replace("_", " ")}`);
      await fetchWatchlist();
      await subscribeToAnime(animeId, animeName);
      return true;
    });
  };

  const removeFromWatchlist = async (animeId: string) => {
    if (!user) return false;

    return withMutationGuard(async () => {
      const { error: deleteError } = await supabase
        .from("watchlist")
        .delete()
        .eq("user_id", user.id)
        .eq("anime_id", animeId);

      if (deleteError) {
        toast.error("Could not remove the title.");
        return false;
      }

      toast.success("Removed from watchlist");
      await fetchWatchlist();
      await unsubscribeFromAnime(animeId);
      return true;
    });
  };

  const getWatchlistStatus = (animeId: string): WatchlistStatus | null => {
    return watchlist.find((item) => item.anime_id === animeId)?.status ?? null;
  };

  return {
    watchlist,
    loading,
    error,
    mutating,
    addToWatchlist,
    removeFromWatchlist,
    getWatchlistStatus,
    refreshWatchlist: fetchWatchlist,
  };
}
