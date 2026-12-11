import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./useAuth";
import { useNotifications } from "./useNotifications";

export interface Comment {
  id: string;
  user_id: string;
  episode_id: string;
  anime_id: string;
  content: string;
  image_url: string | null;
  parent_id: string | null;
  likes_count: number;
  dislikes_count: number;
  created_at: string;
  updated_at: string;
  user?: {
    username: string;
    display_name: string | null;
    avatar_url: string | null;
  };
  replies?: Comment[];
  user_reaction?: "like" | "dislike" | null;
}

type CommentRow = Omit<Comment, "user" | "replies" | "user_reaction">;

interface ProfileLite {
  username: string;
  display_name: string | null;
  avatar_url: string | null;
}

async function loadProfiles(userIds: string[]): Promise<Record<string, ProfileLite>> {
  if (userIds.length === 0) return {};

  const { data, error } = await supabase
    .from("profiles")
    .select("user_id, username, display_name, avatar_url")
    .in("user_id", userIds);

  if (error || !data) return {};

  return Object.fromEntries(
    data.map((profile) => [
      profile.user_id,
      {
        username: profile.username,
        display_name: profile.display_name,
        avatar_url: profile.avatar_url,
      },
    ])
  );
}

export function useComments(episodeId: string, animeId: string) {
  const { user } = useAuth();
  const { createNotification } = useNotifications();
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchComments = useCallback(async () => {
    if (!episodeId) {
      setComments([]);
      return;
    }

    setLoading(true);

    try {
      const { data, error } = await supabase
        .from("comments")
        .select("*")
        .eq("episode_id", episodeId)
        .is("parent_id", null)
        .order("created_at", { ascending: false });

      if (error) {
        setComments([]);
        return;
      }

      const rows = (data ?? []) as unknown as CommentRow[];
      const rootIds = rows.map((row) => row.id);

      let replies: CommentRow[] = [];
      if (rootIds.length > 0) {
        const { data: replyData } = await supabase
          .from("comments")
          .select("*")
          .in("parent_id", rootIds)
          .order("created_at", { ascending: true });
        replies = (replyData ?? []) as unknown as CommentRow[];
      }

      const profiles = await loadProfiles([
        ...new Set([...rows, ...replies].map((row) => row.user_id)),
      ]);

      const reactions: Record<string, "like" | "dislike"> = {};
      const allIds = [...rootIds, ...replies.map((row) => row.id)];
      if (user && allIds.length > 0) {
        const { data: reactionData } = await supabase
          .from("comment_reactions")
          .select("comment_id, reaction_type")
          .eq("user_id", user.id)
          .in("comment_id", allIds);

        for (const reaction of reactionData ?? []) {
          reactions[reaction.comment_id] = reaction.reaction_type as "like" | "dislike";
        }
      }

      const toComment = (row: CommentRow): Comment => ({
        ...row,
        user: profiles[row.user_id] ?? {
          username: "Unknown",
          display_name: null,
          avatar_url: null,
        },
        user_reaction: reactions[row.id] ?? null,
      });

      setComments(
        rows.map((row) => ({
          ...toComment(row),
          replies: replies.filter((reply) => reply.parent_id === row.id).map(toComment),
        }))
      );
    } finally {
      setLoading(false);
    }
  }, [episodeId, user]);

  useEffect(() => {
    fetchComments();
  }, [fetchComments]);

  const addComment = async (
    content: string,
    imageUrl?: string,
    parentId?: string,
    mentionedUserIds?: string[]
  ) => {
    if (!user) {
      throw new Error("Sign in to comment.");
    }

    const { data: currentProfile } = await supabase
      .from("profiles")
      .select("username, display_name")
      .eq("user_id", user.id)
      .maybeSingle();

    const senderName = currentProfile?.display_name || currentProfile?.username || "Someone";

    const { data, error } = await supabase
      .from("comments")
      .insert({
        user_id: user.id,
        episode_id: episodeId,
        anime_id: animeId,
        content,
        image_url: imageUrl,
        parent_id: parentId,
      })
      .select()
      .single();

    if (error || !data) {
      throw new Error("Could not post the comment. Try again.");
    }

    if (mentionedUserIds && mentionedUserIds.length > 0) {
      for (const mentionedUserId of mentionedUserIds) {
        await supabase.from("comment_mentions").insert({
          comment_id: data.id,
          mentioned_user_id: mentionedUserId,
        });

        await createNotification(
          mentionedUserId,
          "mention",
          "You were mentioned",
          `${senderName} mentioned you in a comment`,
          `/watch/${animeId}`,
          data.id,
          animeId
        );
      }
    }

    if (parentId) {
      const { data: parentComment } = await supabase
        .from("comments")
        .select("user_id")
        .eq("id", parentId)
        .maybeSingle();

      if (parentComment && parentComment.user_id !== user.id) {
        await createNotification(
          parentComment.user_id,
          "reply",
          "New reply to your comment",
          `${senderName} replied to your comment`,
          `/watch/${animeId}`,
          data.id,
          animeId
        );
      }
    }

    await fetchComments();
    toast.success(parentId ? "Reply posted" : "Comment posted");
    return data;
  };

  const reactToComment = async (commentId: string, reactionType: "like" | "dislike") => {
    if (!user) {
      toast.error("Sign in to react.");
      return;
    }

    const { data: existing } = await supabase
      .from("comment_reactions")
      .select("id, reaction_type")
      .eq("comment_id", commentId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (existing) {
      if (existing.reaction_type === reactionType) {
        const { error } = await supabase
          .from("comment_reactions")
          .delete()
          .eq("id", existing.id);
        if (error) {
          toast.error("Could not update the reaction.");
          return;
        }
      } else {
        const { error } = await supabase
          .from("comment_reactions")
          .update({ reaction_type: reactionType })
          .eq("id", existing.id);
        if (error) {
          toast.error("Could not update the reaction.");
          return;
        }
      }
    } else {
      const { error } = await supabase.from("comment_reactions").insert({
        user_id: user.id,
        comment_id: commentId,
        reaction_type: reactionType,
      });
      if (error) {
        toast.error("Could not add the reaction.");
        return;
      }

      if (reactionType === "like") {
        const { data: comment } = await supabase
          .from("comments")
          .select("user_id, anime_id")
          .eq("id", commentId)
          .maybeSingle();

        if (comment && comment.user_id !== user.id) {
          const { data: likerProfile } = await supabase
            .from("profiles")
            .select("username, display_name")
            .eq("user_id", user.id)
            .maybeSingle();
          const likerName = likerProfile?.display_name || likerProfile?.username || "Someone";

          await createNotification(
            comment.user_id,
            "like",
            "Someone liked your comment",
            `${likerName} liked your comment`,
            `/watch/${comment.anime_id}`,
            commentId,
            comment.anime_id
          );
        }
      }
    }

    await fetchComments();
  };

  const deleteComment = async (commentId: string) => {
    if (!user) return;

    const { error } = await supabase
      .from("comments")
      .delete()
      .eq("id", commentId)
      .eq("user_id", user.id);

    if (error) {
      toast.error("Could not delete the comment.");
      return;
    }

    toast.success("Comment deleted");
    await fetchComments();
  };

  const uploadImage = async (file: File): Promise<string | null> => {
    if (!user) return null;

    const extension = file.name.split(".").pop() ?? "png";
    const fileName = `${user.id}/${Date.now()}.${extension}`;

    const { error } = await supabase.storage.from("comment-images").upload(fileName, file);

    if (error) {
      toast.error("Could not upload the image.");
      return null;
    }

    const { data } = supabase.storage.from("comment-images").getPublicUrl(fileName);
    return data.publicUrl;
  };

  return {
    comments,
    loading,
    addComment,
    reactToComment,
    deleteComment,
    uploadImage,
    refreshComments: fetchComments,
  };
}
