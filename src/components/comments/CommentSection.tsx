import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AtSign,
  Image as ImageIcon,
  Loader2,
  LogIn,
  MessageCircle,
  Reply,
  Send,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useComments, type Comment } from "@/hooks/useComments";
import { useAuth } from "@/hooks/auth-context";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { COMMENT_MAX_LENGTH, validateCommentImage } from "@/lib/validation";

interface CommentSectionProps {
  episodeId: string;
  animeId: string;
}

interface UserSuggestion {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
}

function relativeTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return formatDistanceToNow(date, { addSuffix: true });
}

export default function CommentSection({ episodeId, animeId }: CommentSectionProps) {
  const { user, profile } = useAuth();
  const {
    comments,
    loading,
    error,
    addComment,
    reactToComment,
    deleteComment,
    uploadImage,
    refreshComments,
  } = useComments(episodeId, animeId);

  const totalCount = comments.reduce(
    (total, comment) => total + 1 + (comment.replies?.length ?? 0),
    0
  );

  return (
    <section className="space-y-5" aria-labelledby="comments-heading">
      <h2 id="comments-heading" className="text-base font-semibold">
        Comments
        {totalCount > 0 && (
          <span className="ml-2 text-sm font-normal tabular-nums text-muted-foreground">
            {totalCount}
          </span>
        )}
      </h2>

      {!user ? (
        <div className="rounded-lg border border-border/60 bg-card p-6 text-center">
          <LogIn className="mx-auto h-5 w-5 text-muted-foreground" aria-hidden="true" />
          <p className="mt-3 text-sm text-muted-foreground">Sign in to join the discussion.</p>
          <Button asChild className="mt-4">
            <Link to="/login">Sign in</Link>
          </Button>
        </div>
      ) : (
        <CommentInput
          profile={profile}
          onSubmit={async (content, imageUrl, mentionedUserIds) => {
            await addComment(content, imageUrl, undefined, mentionedUserIds);
          }}
          uploadImage={uploadImage}
        />
      )}

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border/60 bg-card px-3 py-2 text-sm text-muted-foreground"
        >
          <span>{error}</span>
          <Button variant="outline" size="sm" onClick={() => refreshComments()}>
            Retry
          </Button>
        </div>
      )}

      {loading ? (
        <div className="space-y-4" aria-hidden="true">
          {[0, 1, 2].map((index) => (
            <div key={index} className="flex gap-3">
              <div className="h-9 w-9 shrink-0 rounded-full shimmer" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-32 shimmer rounded" />
                <div className="h-16 w-full shimmer rounded-lg" />
              </div>
            </div>
          ))}
        </div>
      ) : comments.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border/70 px-6 py-10 text-center">
          <MessageCircle className="mx-auto h-5 w-5 text-muted-foreground" aria-hidden="true" />
          <p className="mt-3 text-sm text-muted-foreground">
            No comments yet. Start the conversation.
          </p>
        </div>
      ) : (
        <ul className="space-y-5">
          {comments.map((comment) => (
            <li key={comment.id}>
              <CommentItem
                comment={comment}
                onReact={reactToComment}
                onDelete={deleteComment}
                currentUserId={user?.id}
                canReply={!!user}
                onReply={async (content, imageUrl, mentionedUserIds) => {
                  await addComment(content, imageUrl, comment.id, mentionedUserIds);
                }}
                uploadImage={uploadImage}
                profile={profile}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

interface CommentInputProps {
  profile: { username?: string; avatar_url?: string | null } | null;
  onSubmit: (content: string, imageUrl?: string, mentionedUserIds?: string[]) => Promise<void>;
  uploadImage: (file: File) => Promise<string | null>;
  placeholder?: string;
  onCancel?: () => void;
  autoFocus?: boolean;
  compact?: boolean;
}

function CommentInput({
  profile,
  onSubmit,
  uploadImage,
  placeholder,
  onCancel,
  autoFocus,
  compact,
}: CommentInputProps) {
  const [text, setText] = useState("");
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);
  const [postError, setPostError] = useState<string | null>(null);
  const [mentionQuery, setMentionQuery] = useState("");
  const [showMentions, setShowMentions] = useState(false);
  const [mentionSuggestions, setMentionSuggestions] = useState<UserSuggestion[]>([]);
  const [mentionedUsers, setMentionedUsers] = useState<UserSuggestion[]>([]);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (autoFocus) textareaRef.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    return () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
    };
  }, [imagePreview]);

  useEffect(() => {
    let cancelled = false;

    const searchUsers = async () => {
      if (!showMentions) {
        setMentionSuggestions([]);
        return;
      }

      const base = supabase
        .from("profiles")
        .select("user_id, username, display_name, avatar_url");

      const { data, error } = await (
        mentionQuery
          ? base.ilike("username", `%${mentionQuery}%`)
          : base
      ).limit(8);

      if (cancelled || error || !data) return;

      setMentionSuggestions(
        data.map((entry) => ({
          id: entry.user_id,
          username: entry.username,
          display_name: entry.display_name,
          avatar_url: entry.avatar_url,
        }))
      );
    };

    const timer = window.setTimeout(searchUsers, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [mentionQuery, showMentions]);

  const handleTextChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = event.target.value;
    setText(value);

    const lastAtIndex = value.lastIndexOf("@");
    if (lastAtIndex !== -1 && lastAtIndex < value.length) {
      const afterAt = value.substring(lastAtIndex + 1);
      if (!afterAt.includes(" ")) {
        setMentionQuery(afterAt);
        setShowMentions(true);
        return;
      }
    }
    setShowMentions(false);
  };

  const handleMentionSelect = (user: UserSuggestion) => {
    const lastAtIndex = text.lastIndexOf("@");
    if (lastAtIndex === -1) return;
    const nextText = text.substring(0, lastAtIndex) + `@${user.username} `;
    setText(nextText);
    setMentionedUsers((previous) => [
      ...previous.filter((entry) => entry.id !== user.id),
      user,
    ]);
    setShowMentions(false);
    setMentionQuery("");
    textareaRef.current?.focus();
  };

  const handleImageSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const validationError = validateCommentImage(file);
    if (validationError) {
      setPostError(validationError);
      event.target.value = "";
      return;
    }
    setPostError(null);
    setSelectedImage(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const clearImage = () => {
    setSelectedImage(null);
    setImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSubmit = async () => {
    if (posting) return;
    if (!text.trim() && !selectedImage) return;

    setPosting(true);
    setPostError(null);

    try {
      let imageUrl: string | undefined;
      if (selectedImage) {
        const uploaded = await uploadImage(selectedImage);
        if (!uploaded) {
          setPostError("The image could not be uploaded. Try again.");
          return;
        }
        imageUrl = uploaded;
      }

      await onSubmit(text.trim(), imageUrl, mentionedUsers.map((entry) => entry.id));
      setText("");
      setMentionedUsers([]);
      setShowMentions(false);
      clearImage();
      onCancel?.();
    } catch (caught) {
      setPostError(
        caught instanceof Error ? caught.message : "Could not post the comment. Try again."
      );
    } finally {
      setPosting(false);
    }
  };

  return (
    <div className={cn("rounded-lg border border-border/60 bg-card", compact ? "p-3" : "p-4")}>
      <div className="flex gap-3">
        <Avatar className={compact ? "h-8 w-8" : "h-9 w-9"}>
          <AvatarImage src={profile?.avatar_url || undefined} alt="" />
          <AvatarFallback className="bg-secondary text-xs text-foreground">
            {profile?.username?.charAt(0).toUpperCase() || "?"}
          </AvatarFallback>
        </Avatar>

        <div className="min-w-0 flex-1 space-y-2">
          <div className="relative">
            <label htmlFor={compact ? "reply-input" : "comment-input"} className="sr-only">
              {placeholder ?? "Write a comment"}
            </label>
            <Textarea
              id={compact ? "reply-input" : "comment-input"}
              ref={textareaRef}
              placeholder={placeholder || "Write a comment. Use @ to mention someone."}
              value={text}
              onChange={handleTextChange}
              maxLength={COMMENT_MAX_LENGTH}
              className={cn("resize-none bg-background/60", compact ? "min-h-[60px]" : "min-h-[84px]")}
            />

            {showMentions && mentionSuggestions.length > 0 && (
              <div className="absolute bottom-full left-0 right-0 z-20 mb-2 max-h-64 overflow-y-auto rounded-md border border-border/70 bg-popover p-1 shadow-lg">
                {mentionSuggestions.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => handleMentionSelect(entry)}
                    className="flex min-h-10 w-full items-center gap-2 rounded px-2 py-1.5 text-left transition-colors hover:bg-secondary"
                  >
                    <Avatar className="h-6 w-6">
                      <AvatarImage src={entry.avatar_url || undefined} alt="" />
                      <AvatarFallback className="bg-secondary text-[10px]">
                        {entry.username.charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <span className="text-sm font-medium">@{entry.username}</span>
                    {entry.display_name && (
                      <span className="truncate text-xs text-muted-foreground">
                        {entry.display_name}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {imagePreview && (
            <div className="relative inline-block">
              <img
                src={imagePreview}
                alt="Selected attachment preview"
                className="max-h-32 rounded-md border border-border/60"
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="absolute -right-2 -top-2 h-8 w-8"
                onClick={clearImage}
                aria-label="Remove attachment"
                disabled={posting}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </div>
          )}

          {postError && (
            <p role="alert" className="text-xs text-destructive">
              {postError}
            </p>
          )}

          <div className="flex items-center gap-1">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handleImageSelect}
              className="hidden"
              aria-hidden="true"
              tabIndex={-1}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Attach an image"
              disabled={posting}
            >
              <ImageIcon className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Mention a user"
              disabled={posting}
              onClick={() => {
                if (!textareaRef.current) return;
                const position = textareaRef.current.selectionStart;
                setText(`${text.slice(0, position)}@${text.slice(position)}`);
                window.setTimeout(() => {
                  textareaRef.current?.focus();
                  textareaRef.current?.setSelectionRange(position + 1, position + 1);
                }, 0);
              }}
            >
              <AtSign className="h-4 w-4" aria-hidden="true" />
            </Button>
            {onCancel && (
              <Button type="button" variant="ghost" size="sm" onClick={onCancel} disabled={posting}>
                Cancel
              </Button>
            )}
            <Button
              type="button"
              onClick={handleSubmit}
              disabled={posting || (!text.trim() && !selectedImage)}
              size="sm"
              className="ml-auto gap-2"
            >
              {posting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-4 w-4" aria-hidden="true" />
              )}
              {posting ? "Posting…" : "Post"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface CommentItemProps {
  comment: Comment;
  onReact: (commentId: string, type: "like" | "dislike") => Promise<void>;
  onDelete: (commentId: string) => Promise<void>;
  currentUserId?: string;
  isReply?: boolean;
  canReply?: boolean;
  onReply: (content: string, imageUrl?: string, mentionedUserIds?: string[]) => Promise<void>;
  uploadImage: (file: File) => Promise<string | null>;
  profile: { username?: string; avatar_url?: string | null } | null;
}

function CommentItem({
  comment,
  onReact,
  onDelete,
  currentUserId,
  isReply = false,
  canReply = false,
  onReply,
  uploadImage,
  profile,
}: CommentItemProps) {
  const [showReplies, setShowReplies] = useState(true);
  const [showReplyInput, setShowReplyInput] = useState(false);
  const [reacting, setReacting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const replies = comment.replies ?? [];

  const handleReact = async (type: "like" | "dislike") => {
    if (reacting) return;
    setReacting(true);
    try {
      await onReact(comment.id, type);
    } finally {
      setReacting(false);
    }
  };

  const handleDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await onDelete(comment.id);
    } finally {
      setDeleting(false);
    }
  };

  const username = comment.user?.username;
  const name = comment.user?.display_name || username || "Anonymous";

  return (
    <div className={isReply ? "ml-6 mt-3 sm:ml-10" : ""}>
      <div className="flex gap-3">
        <Avatar className={isReply ? "h-8 w-8" : "h-9 w-9"}>
          <AvatarImage src={comment.user?.avatar_url || undefined} alt="" />
          <AvatarFallback className="bg-secondary text-xs text-foreground">
            {username?.charAt(0).toUpperCase() || "?"}
          </AvatarFallback>
        </Avatar>

        <div className="min-w-0 flex-1">
          <div className="rounded-lg border border-border/60 bg-card p-3">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="text-sm font-medium">{name}</span>
              {username && username !== "Unknown" && (
                <span className="text-xs text-muted-foreground">@{username}</span>
              )}
              <span className="text-xs text-muted-foreground" aria-hidden="true">
                ·
              </span>
              <span className="text-xs text-muted-foreground">
                {relativeTime(comment.created_at)}
              </span>
            </div>

            {comment.content && (
              <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed">
                {comment.content.split(/(@\w+)/g).map((part, index) =>
                  part.startsWith("@") ? (
                    <span key={index} className="font-medium text-foreground">
                      {part}
                    </span>
                  ) : (
                    part
                  )
                )}
              </p>
            )}

            {comment.image_url && (
              <img
                src={comment.image_url}
                alt="Comment attachment"
                loading="lazy"
                className="mt-2 max-h-64 w-auto rounded-md border border-border/60"
              />
            )}
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className={cn(
                "h-8 gap-1 px-2 text-muted-foreground",
                comment.user_reaction === "like" && "text-foreground"
              )}
              onClick={() => handleReact("like")}
              disabled={reacting}
              aria-pressed={comment.user_reaction === "like"}
              aria-label="Like this comment"
            >
              <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
              {comment.likes_count > 0 && (
                <span className="tabular-nums">{comment.likes_count}</span>
              )}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className={cn(
                "h-8 gap-1 px-2 text-muted-foreground",
                comment.user_reaction === "dislike" && "text-foreground"
              )}
              onClick={() => handleReact("dislike")}
              disabled={reacting}
              aria-pressed={comment.user_reaction === "dislike"}
              aria-label="Dislike this comment"
            >
              <ThumbsDown className="h-3.5 w-3.5" aria-hidden="true" />
              {comment.dislikes_count > 0 && (
                <span className="tabular-nums">{comment.dislikes_count}</span>
              )}
            </Button>

            {!isReply && canReply && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 gap-1 px-2 text-muted-foreground"
                onClick={() => setShowReplyInput((open) => !open)}
              >
                <Reply className="h-3.5 w-3.5" aria-hidden="true" />
                Reply
              </Button>
            )}

            {currentUserId === comment.user_id && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 px-2 text-muted-foreground hover:text-destructive"
                onClick={handleDelete}
                disabled={deleting}
                aria-label="Delete this comment"
              >
                {deleting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </Button>
            )}
          </div>

          {showReplyInput && (
            <div className="mt-2">
              <CommentInput
                profile={profile}
                onSubmit={async (content, imageUrl, mentionedUserIds) => {
                  await onReply(content, imageUrl, mentionedUserIds);
                  setShowReplyInput(false);
                }}
                uploadImage={uploadImage}
                placeholder={
                  username ? `Reply to @${username}` : "Write a reply"
                }
                onCancel={() => setShowReplyInput(false)}
                autoFocus
                compact
              />
            </div>
          )}

          {replies.length > 0 && (
            <div className="mt-2">
              <button
                type="button"
                onClick={() => setShowReplies((open) => !open)}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                {showReplies ? "Hide" : "Show"} {replies.length}{" "}
                {replies.length === 1 ? "reply" : "replies"}
              </button>

              {showReplies && (
                <div>
                  {replies.map((reply) => (
                    <CommentItem
                      key={reply.id}
                      comment={reply}
                      onReact={onReact}
                      onDelete={onDelete}
                      currentUserId={currentUserId}
                      isReply
                      canReply={false}
                      onReply={onReply}
                      uploadImage={uploadImage}
                      profile={profile}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
