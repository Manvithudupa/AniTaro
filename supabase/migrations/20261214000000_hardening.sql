-- Hardening pass: query indexes, bounded input, and secure notification writes.
-- This is a new migration; the already-applied files are left untouched.

/* ------------------------------------------------------------------------- */
/* Indexes for the queries the client actually runs                          */
/* ------------------------------------------------------------------------- */

CREATE INDEX IF NOT EXISTS comments_episode_created_idx
  ON public.comments (episode_id, created_at DESC)
  WHERE parent_id IS NULL;

CREATE INDEX IF NOT EXISTS comments_parent_created_idx
  ON public.comments (parent_id, created_at ASC)
  WHERE parent_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS comment_reactions_comment_idx
  ON public.comment_reactions (comment_id);

CREATE INDEX IF NOT EXISTS notifications_user_created_idx
  ON public.notifications (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS watchlist_user_updated_idx
  ON public.watchlist (user_id, updated_at DESC);

-- The unique constraints on watchlist and anime_subscriptions already cover
-- (user_id, anime_id), so no extra index is added for those lookups.

/* ------------------------------------------------------------------------- */
/* Input limits and dedupe guarantees                                        */
/* ------------------------------------------------------------------------- */

UPDATE public.comments
  SET content = left(content, 2000)
  WHERE char_length(content) > 2000;

ALTER TABLE public.comments DROP CONSTRAINT IF EXISTS comments_content_length;
ALTER TABLE public.comments
  ADD CONSTRAINT comments_content_length CHECK (char_length(content) <= 2000);

-- Remove pre-existing duplicates before enforcing uniqueness.
DELETE FROM public.comment_mentions a
  USING public.comment_mentions b
  WHERE a.id > b.id
    AND a.comment_id = b.comment_id
    AND a.mentioned_user_id = b.mentioned_user_id;

CREATE UNIQUE INDEX IF NOT EXISTS comment_mentions_comment_user_key
  ON public.comment_mentions (comment_id, mentioned_user_id);

DELETE FROM public.notifications a
  USING public.notifications b
  WHERE a.id > b.id
    AND a.user_id = b.user_id
    AND a.type = b.type
    AND a.related_comment_id = b.related_comment_id
    AND a.from_user_id = b.from_user_id
    AND a.type IN ('like', 'mention');

CREATE UNIQUE INDEX IF NOT EXISTS notifications_comment_event_key
  ON public.notifications (user_id, type, related_comment_id, from_user_id)
  WHERE type IN ('like', 'mention');

/* ------------------------------------------------------------------------- */
/* Replies must belong to the same episode as their parent                   */
/* ------------------------------------------------------------------------- */

CREATE OR REPLACE FUNCTION public.ensure_comment_parent_matches_episode()
RETURNS TRIGGER AS $$
DECLARE
  parent_episode TEXT;
BEGIN
  IF NEW.parent_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT episode_id INTO parent_episode
  FROM public.comments
  WHERE id = NEW.parent_id;

  IF parent_episode IS NULL THEN
    RAISE EXCEPTION 'Parent comment does not exist';
  END IF;

  IF parent_episode <> NEW.episode_id THEN
    RAISE EXCEPTION 'Reply must belong to the same episode as its parent';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS ensure_comment_parent_episode ON public.comments;
CREATE TRIGGER ensure_comment_parent_episode
  BEFORE INSERT OR UPDATE OF parent_id, episode_id ON public.comments
  FOR EACH ROW EXECUTE FUNCTION public.ensure_comment_parent_matches_episode();

/* ------------------------------------------------------------------------- */
/* Notifications and mentions are created only by verified server functions  */
/* ------------------------------------------------------------------------- */

-- Clients could previously insert a notification for any user, or a mention
-- for any comment. Both insert policies are removed; the functions below own
-- these writes and derive the actor from auth.uid().
DROP POLICY IF EXISTS "Authenticated users can insert notifications" ON public.notifications;
DROP POLICY IF EXISTS "Authenticated users can insert mentions" ON public.comment_mentions;

CREATE OR REPLACE FUNCTION public.create_comment_notifications(
  p_comment_id UUID,
  p_mentioned_user_ids UUID[] DEFAULT '{}'
)
RETURNS VOID AS $$
DECLARE
  actor UUID := auth.uid();
  current_comment public.comments%ROWTYPE;
  parent_comment public.comments%ROWTYPE;
  actor_name TEXT;
  mentioned UUID;
BEGIN
  IF actor IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO current_comment FROM public.comments WHERE id = p_comment_id;
  IF current_comment.id IS NULL THEN
    RAISE EXCEPTION 'Comment does not exist';
  END IF;
  IF current_comment.user_id <> actor THEN
    RAISE EXCEPTION 'Only the comment author can notify mentions';
  END IF;

  SELECT COALESCE(NULLIF(display_name, ''), username) INTO actor_name
  FROM public.profiles
  WHERE user_id = actor;

  actor_name := COALESCE(actor_name, 'Someone');

  IF p_mentioned_user_ids IS NOT NULL THEN
    FOREACH mentioned IN ARRAY p_mentioned_user_ids LOOP
      CONTINUE WHEN mentioned IS NULL OR mentioned = actor;
      CONTINUE WHEN NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = mentioned);

      INSERT INTO public.comment_mentions (comment_id, mentioned_user_id)
      VALUES (p_comment_id, mentioned)
      ON CONFLICT DO NOTHING;

      INSERT INTO public.notifications (
        user_id, type, title, message, link,
        related_comment_id, related_anime_id, from_user_id
      )
      VALUES (
        mentioned,
        'mention',
        'You were mentioned',
        actor_name || ' mentioned you in a comment',
        '/watch/' || current_comment.anime_id,
        p_comment_id,
        current_comment.anime_id,
        actor
      )
      ON CONFLICT DO NOTHING;
    END LOOP;
  END IF;

  IF current_comment.parent_id IS NOT NULL THEN
    SELECT * INTO parent_comment FROM public.comments WHERE id = current_comment.parent_id;
    IF parent_comment.id IS NOT NULL AND parent_comment.user_id <> actor THEN
      INSERT INTO public.notifications (
        user_id, type, title, message, link,
        related_comment_id, related_anime_id, from_user_id
      )
      VALUES (
        parent_comment.user_id,
        'reply',
        'New reply to your comment',
        actor_name || ' replied to your comment',
        '/watch/' || current_comment.anime_id,
        p_comment_id,
        current_comment.anime_id,
        actor
      );
    END IF;
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.notify_comment_like(p_comment_id UUID)
RETURNS VOID AS $$
DECLARE
  actor UUID := auth.uid();
  liked_comment public.comments%ROWTYPE;
  actor_name TEXT;
BEGIN
  IF actor IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.comment_reactions
    WHERE comment_id = p_comment_id AND user_id = actor AND reaction_type = 'like'
  ) THEN
    RAISE EXCEPTION 'A like is required before notifying';
  END IF;

  SELECT * INTO liked_comment FROM public.comments WHERE id = p_comment_id;
  IF liked_comment.id IS NULL OR liked_comment.user_id = actor THEN
    RETURN;
  END IF;

  SELECT COALESCE(NULLIF(display_name, ''), username) INTO actor_name
  FROM public.profiles
  WHERE user_id = actor;

  INSERT INTO public.notifications (
    user_id, type, title, message, link,
    related_comment_id, related_anime_id, from_user_id
  )
  VALUES (
    liked_comment.user_id,
    'like',
    'Someone liked your comment',
    COALESCE(actor_name, 'Someone') || ' liked your comment',
    '/watch/' || liked_comment.anime_id,
    p_comment_id,
    liked_comment.anime_id,
    actor
  )
  ON CONFLICT DO NOTHING;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.create_comment_notifications(UUID, UUID[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.notify_comment_like(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_comment_notifications(UUID, UUID[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.notify_comment_like(UUID) TO authenticated;

/* ------------------------------------------------------------------------- */
/* Policy tightening                                                        */
/* ------------------------------------------------------------------------- */

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own watchlist" ON public.watchlist;
CREATE POLICY "Users can update own watchlist" ON public.watchlist
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own subscriptions" ON public.anime_subscriptions;
CREATE POLICY "Users can update own subscriptions" ON public.anime_subscriptions
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Uploads must stay inside the uploader's own folder, not merely be authenticated.
DROP POLICY IF EXISTS "Authenticated users can upload comment images" ON storage.objects;
CREATE POLICY "Users can upload own comment images" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'comment-images'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

UPDATE storage.buckets
SET file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
WHERE id = 'comment-images';
