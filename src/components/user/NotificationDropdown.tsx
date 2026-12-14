import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { AtSign, Bell, Check, Heart, MessageCircle, Tv } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { useNotifications, type NotificationType } from "@/hooks/notifications-context";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";

interface NotificationDropdownProps {
  onClose: () => void;
}

const ICONS: Record<NotificationType, typeof Bell> = {
  reply: MessageCircle,
  like: Heart,
  mention: AtSign,
  new_episode: Tv,
};

function relativeTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return formatDistanceToNow(date, { addSuffix: true });
}

export default function NotificationDropdown({ onClose }: NotificationDropdownProps) {
  const { notifications, markAsRead, markAllAsRead, unreadCount, error } =
    useNotifications();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        onClose();
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [onClose]);

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label="Notifications"
      className="fade-in absolute right-0 top-full z-50 mt-2 w-[min(20rem,calc(100vw-2rem))] overflow-hidden rounded-lg border border-border/70 bg-popover shadow-xl"
    >
      <div className="flex items-center justify-between border-b border-border/60 px-4 py-3">
        <h2 className="text-sm font-medium">Notifications</h2>
        {unreadCount > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={markAllAsRead}
            className="h-8 gap-1 px-2 text-xs"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            Mark all read
          </Button>
        )}
      </div>

      <ScrollArea className="max-h-[380px]">
        {error ? (
          <p role="alert" className="px-6 py-10 text-center text-sm text-muted-foreground">
            {error}
          </p>
        ) : notifications.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <Bell className="mx-auto mb-3 h-5 w-5 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">No notifications yet.</p>
          </div>
        ) : (
          <ul className="divide-y divide-border/60">
            {notifications.map((notification) => {
              const Icon = ICONS[notification.type] ?? Bell;
              return (
                <li key={notification.id}>
                  <Link
                    to={notification.link || "/"}
                    onClick={() => {
                      if (!notification.is_read) void markAsRead(notification.id);
                      onClose();
                    }}
                    className="flex gap-3 px-4 py-3 transition-colors hover:bg-secondary/50"
                  >
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border/70 text-muted-foreground">
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-foreground">
                        {notification.title}
                      </span>
                      <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-muted-foreground">
                        {notification.message}
                      </span>
                      <span className="mt-1 block text-[11px] text-muted-foreground/80">
                        {relativeTime(notification.created_at)}
                      </span>
                    </span>
                    {!notification.is_read && (
                      <span
                        className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-foreground"
                        aria-label="Unread"
                      />
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </ScrollArea>
    </div>
  );
}
