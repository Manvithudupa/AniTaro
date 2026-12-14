/**
 * Supabase schema types.
 *
 * Kept in sync with `supabase/migrations`. Relationship metadata is omitted
 * because the app never embeds related tables; including it made the generated
 * conditional types fail under `strict`.
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "14.1";
  };
  public: {
    Tables: {
      anime_subscriptions: {
        Row: {
          anime_id: string;
          anime_name: string;
          created_at: string;
          id: string;
          last_episode_count: number | null;
          user_id: string;
        };
        Insert: {
          anime_id: string;
          anime_name: string;
          created_at?: string;
          id?: string;
          last_episode_count?: number | null;
          user_id: string;
        };
        Update: {
          anime_id?: string;
          anime_name?: string;
          created_at?: string;
          id?: string;
          last_episode_count?: number | null;
          user_id?: string;
        };
        Relationships: [];
      };
      comment_mentions: {
        Row: {
          comment_id: string;
          created_at: string;
          id: string;
          mentioned_user_id: string;
        };
        Insert: {
          comment_id: string;
          created_at?: string;
          id?: string;
          mentioned_user_id: string;
        };
        Update: {
          comment_id?: string;
          created_at?: string;
          id?: string;
          mentioned_user_id?: string;
        };
        Relationships: [];
      };
      comment_reactions: {
        Row: {
          comment_id: string;
          created_at: string;
          id: string;
          reaction_type: string;
          user_id: string;
        };
        Insert: {
          comment_id: string;
          created_at?: string;
          id?: string;
          reaction_type: string;
          user_id: string;
        };
        Update: {
          comment_id?: string;
          created_at?: string;
          id?: string;
          reaction_type?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      comments: {
        Row: {
          anime_id: string;
          content: string;
          created_at: string;
          dislikes_count: number | null;
          episode_id: string;
          id: string;
          image_url: string | null;
          likes_count: number | null;
          parent_id: string | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          anime_id: string;
          content: string;
          created_at?: string;
          dislikes_count?: number | null;
          episode_id: string;
          id?: string;
          image_url?: string | null;
          likes_count?: number | null;
          parent_id?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          anime_id?: string;
          content?: string;
          created_at?: string;
          dislikes_count?: number | null;
          episode_id?: string;
          id?: string;
          image_url?: string | null;
          likes_count?: number | null;
          parent_id?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          created_at: string;
          from_user_id: string | null;
          id: string;
          is_read: boolean | null;
          link: string | null;
          message: string;
          related_anime_id: string | null;
          related_comment_id: string | null;
          title: string;
          type: Database["public"]["Enums"]["notification_type"];
          user_id: string;
        };
        Insert: {
          created_at?: string;
          from_user_id?: string | null;
          id?: string;
          is_read?: boolean | null;
          link?: string | null;
          message: string;
          related_anime_id?: string | null;
          related_comment_id?: string | null;
          title: string;
          type: Database["public"]["Enums"]["notification_type"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          from_user_id?: string | null;
          id?: string;
          is_read?: boolean | null;
          link?: string | null;
          message?: string;
          related_anime_id?: string | null;
          related_comment_id?: string | null;
          title?: string;
          type?: Database["public"]["Enums"]["notification_type"];
          user_id?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          avatar_url: string | null;
          bio: string | null;
          created_at: string;
          display_name: string | null;
          gender: Database["public"]["Enums"]["gender_type"] | null;
          id: string;
          updated_at: string;
          user_id: string;
          username: string;
        };
        Insert: {
          avatar_url?: string | null;
          bio?: string | null;
          created_at?: string;
          display_name?: string | null;
          gender?: Database["public"]["Enums"]["gender_type"] | null;
          id?: string;
          updated_at?: string;
          user_id: string;
          username: string;
        };
        Update: {
          avatar_url?: string | null;
          bio?: string | null;
          created_at?: string;
          display_name?: string | null;
          gender?: Database["public"]["Enums"]["gender_type"] | null;
          id?: string;
          updated_at?: string;
          user_id?: string;
          username?: string;
        };
        Relationships: [];
      };
      watchlist: {
        Row: {
          anime_id: string;
          anime_name: string;
          anime_poster: string | null;
          created_at: string;
          id: string;
          status: Database["public"]["Enums"]["watchlist_status"];
          updated_at: string;
          user_id: string;
        };
        Insert: {
          anime_id: string;
          anime_name: string;
          anime_poster?: string | null;
          created_at?: string;
          id?: string;
          status?: Database["public"]["Enums"]["watchlist_status"];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          anime_id?: string;
          anime_name?: string;
          anime_poster?: string | null;
          created_at?: string;
          id?: string;
          status?: Database["public"]["Enums"]["watchlist_status"];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      create_comment_notifications: {
        Args: { p_comment_id: string; p_mentioned_user_ids?: string[] };
        Returns: undefined;
      };
      notify_comment_like: {
        Args: { p_comment_id: string };
        Returns: undefined;
      };
    };
    Enums: {
      gender_type: "male" | "female" | "other";
      notification_type: "reply" | "like" | "mention" | "new_episode";
      watchlist_status: "watching" | "completed" | "plan_to_watch" | "dropped";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
