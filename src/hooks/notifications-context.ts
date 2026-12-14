import { createContext, useContext } from "react";

export type NotificationType = "reply" | "like" | "mention" | "new_episode";

export interface Notification {
  id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  message: string;
  link: string | null;
  related_comment_id: string | null;
  related_anime_id: string | null;
  from_user_id: string | null;
  is_read: boolean;
  created_at: string;
  from_user?: {
    username: string;
    avatar_url: string | null;
  };
}

export interface NotificationsContextValue {
  notifications: Notification[];
  unreadCount: number;
  loading: boolean;
  error: string | null;
  markAsRead: (notificationId: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
}

export const NotificationsContext = createContext<NotificationsContextValue | undefined>(
  undefined
);

export function useNotifications(): NotificationsContextValue {
  const context = useContext(NotificationsContext);
  if (context === undefined) {
    throw new Error("useNotifications must be used within a NotificationsProvider");
  }
  return context;
}
