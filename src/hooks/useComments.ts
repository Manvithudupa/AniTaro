import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./auth-context";
import { logDevError } from "@/lib/logger";
import {
  isSafeHttpUrl,
  isUuid,
  sanitizeCommentContent,
  sanitizeMentionIds,
  validateCommentImage,
} from "@/lib/validation";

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

const ROOT_COMMENT_LIMIT = 40;
const REPLY_COMMENT_LIMIT = 200;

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
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Reaction clicks are ignored while one is already running for that comment.
  const pendingReactions = useRef(new Set<string>());

  const fetchComments = useCallback(async () => {
    if (!episodeId) {
      setComments([]);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const { data, error: rootError } = await supabase
        .from("comments")
        .select("*")
        .eq("episode_id", episodeId)
        .is("parent_id", null)
        .order("created_at", { ascending: false })
        .limit(ROOT_COMMENT_LIMIT);

      if (rootError) {
        setError("Comments could not be loaded.");
        return;
      }

      const rows = (data ?? []) as unknown as CommentRow[];
      const rootIds = rows.map((row) => row.id);

      let replies: CommentRow[] = [];
      if (rootIds.length > 0) {
        const { data: replyData, error: replyError } = await supabase
          .from("comments")
          .select("*")
          .in("parent_id", rootIds)
          .order("created_at", { ascending: true })
          .limit(REPLY_COMMENT_LIMIT);
        if (replyError) {
          setError("Some replies could not be loaded.");
        }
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
    void fetchComments();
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

    const sanitized = sanitizeCommentContent(content);
    if (!sanitized && !imageUrl) {
      throw new Error("Write something before posting.");
    }
    if (imageUrl && !isSafeHttpUrl(imageUrl)) {
      throw new Error("That attachment link is not valid.");
    }
    if (parentId && !isUuid(parentId)) {
      throw new Error("That reply target is not valid.");
    }

    const { data, error: insertError } = await supabase
      .from("comments")
      .insert({
        user_id: user.id,
        episode_id: episodeId,
        anime_id: animeId,
        content: sanitized ?? "",
        image_url: imageUrl ?? null,
        parent_id: parentId ?? null,
      })
      .select()
      .single();

    if (insertError || !data) {
      throw new Error("Could not post the comment. Try again.");
    }

    // Mentions and notifications are created by a database function that
    // verifies the caller authored this comment. A failure here must not lose
    // the posted comment.
    const mentionIds = sanitizeMentionIds(mentionedUserIds, user.id);
    const { error: notifyError } = await supabase.rpc("create_comment_notifications", {
      p_comment_id: data.id,
      p_mentioned_user_ids: mentionIds,
    });
    if (notifyError) logDevError("Could not create comment notifications", notifyError);

    await fetchComments();
    toast.success(parentId ? "Reply posted" : "Comment posted");
    return data;
  };

  const reactToComment = async (commentId: string, reactionType: "like" | "dislike") => {
    if (!user) {
      toast.error("Sign in to react.");
      return;
    }
    if (!isUuid(commentId) || pendingReactions.current.has(commentId)) return;

    pendingReactions.current.add(commentId);
    try {
      const { data: existing } = await supabase
        .from("comment_reactions")
        .select("id, reaction_type")
        .eq("comment_id", commentId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (existing) {
        if (existing.reaction_type === reactionType) {
          const { error: deleteError } = await supabase
            .from("comment_reactions")
            .delete()
            .eq("id", existing.id)
            .eq("user_id", user.id);
          if (deleteError) {
            toast.error("Could not update the reaction.");
            return;
          }
        } else {
          const { error: updateError } = await supabase
            .from("comment_reactions")
            .update({ reaction_type: reactionType })
            .eq("id", existing.id)
            .eq("user_id", user.id);
          if (updateError) {
            toast.error("Could not update the reaction.");
            return;
          }
        }
      } else {
        const { error: insertError } = await supabase.from("comment_reactions").insert({
          user_id: user.id,
          comment_id: commentId,
          reaction_type: reactionType,
        });
        if (insertError) {
          toast.error("Could not add the reaction.");
          return;
        }

        if (reactionType === "like") {
          const { error: notifyError } = await supabase.rpc("notify_comment_like", {
            p_comment_id: commentId,
          });
          if (notifyError) logDevError("Could not create like notification", notifyError);
        }
      }

      await fetchComments();
    } finally {
      pendingReactions.current.delete(commentId);
    }
  };

  const deleteComment = async (commentId: string) => {
    if (!user || !isUuid(commentId)) return;

    const { error: deleteError } = await supabase
      .from("comments")
      .delete()
      .eq("id", commentId)
      .eq("user_id", user.id);

    if (deleteError) {
      toast.error("Could not delete the comment.");
      return;
    }

    toast.success("Comment deleted");
    await fetchComments();
  };

  const uploadImage = async (file: File): Promise<string | null> => {
    if (!user) return null;

    const validationError = validateCommentImage(file);
    if (validationError) {
      toast.error(validationError);
      return null;
    }

    const extension = file.type === "image/png"
      ? "png"
      : file.type === "image/webp"
        ? "webp"
        : file.type === "image/gif"
          ? "gif"
          : "jpg";
    const fileName = `${user.id}/${Date.now()}.${extension}`;

    const { error: uploadError } = await supabase.storage
      .from("comment-images")
      .upload(fileName, file, { contentType: file.type, upsert: false });

    if (uploadError) {
      toast.error("Could not upload the image.");
      return null;
    }

    const { data } = supabase.storage.from("comment-images").getPublicUrl(fileName);
    return data.publicUrl;
  };

  return {
    comments,
    loading,
    error,
    addComment,
    reactToComment,
    deleteComment,
    uploadImage,
    refreshComments: fetchComments,
  };
}
