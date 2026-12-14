import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Loader2, LogIn, RefreshCw, Save, User } from "lucide-react";
import { toast } from "sonner";
import Header from "@/components/layout/Header";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { PosterImage } from "@/components/ui/poster-image";
import { useAuth } from "@/hooks/auth-context";
import { useAnilistAvatars } from "@/hooks/useAnilistAvatars";
import { supabase } from "@/integrations/supabase/client";

type Gender = "male" | "female" | "other";

export default function ProfilePage() {
  const { user, profile, loading, profileError, refreshProfile } = useAuth();
  const navigate = useNavigate();

  const [saving, setSaving] = useState(false);
  const [checkingUsername, setCheckingUsername] = useState(false);
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const usernameCheckId = useRef(0);

  const [formData, setFormData] = useState({
    username: "",
    display_name: "",
    gender: "" as Gender | "",
    bio: "",
    avatar_url: "",
  });

  const { avatars: anilistAvatars, loading: avatarsLoading } = useAnilistAvatars();

  useEffect(() => {
    if (!loading && !user) {
      navigate("/login", { replace: true });
    }
  }, [user, loading, navigate]);

  useEffect(() => {
    if (!profile) return;
    setFormData({
      username: profile.username || "",
      display_name: profile.display_name || "",
      gender: profile.gender || "",
      bio: profile.bio || "",
      avatar_url: profile.avatar_url || "",
    });
  }, [profile]);

  const checkUsernameAvailability = async (username: string): Promise<boolean> => {
    if (!username || username.length < 3) {
      setUsernameError("Username must be at least 3 characters.");
      return false;
    }

    if (!/^[a-zA-Z0-9_]+$/.test(username)) {
      setUsernameError("Use letters, numbers, and underscores only.");
      return false;
    }

    const requestId = usernameCheckId.current + 1;
    usernameCheckId.current = requestId;
    setCheckingUsername(true);

    const { data, error } = await supabase
      .from("profiles")
      .select("id")
      .eq("username", username)
      .neq("user_id", user?.id || "")
      .maybeSingle();

    if (requestId !== usernameCheckId.current) return false;

    setCheckingUsername(false);

    if (error) {
      setUsernameError("Could not check that username. Try again.");
      return false;
    }

    if (data) {
      setUsernameError("That username is already taken.");
      return false;
    }

    setUsernameError(null);
    return true;
  };

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || saving) return;

    const available = await checkUsernameAvailability(formData.username);
    if (!available) return;

    setSaving(true);

    try {
      const values = {
        username: formData.username,
        display_name: formData.display_name || null,
        gender: formData.gender || null,
        bio: formData.bio || null,
        avatar_url: formData.avatar_url || null,
      };

      if (profile) {
        const { error } = await supabase
          .from("profiles")
          .update(values)
          .eq("user_id", user.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("profiles").insert({
          user_id: user.id,
          ...values,
        });
        if (error) throw error;
      }

      await refreshProfile();
      toast.success("Profile saved");
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : "Could not save the profile.");
    } finally {
      setSaving(false);
    }
  };

  const generateRandomAvatar = () => {
    if (anilistAvatars.length === 0) return;
    const index = Math.floor(Math.random() * anilistAvatars.length);
    setFormData((previous) => ({ ...previous, avatar_url: anilistAvatars[index] }));
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <div className="shell max-w-4xl py-10">
          <div className="h-8 w-40 shimmer rounded" />
          <div className="mt-8 h-96 w-full shimmer rounded-lg" />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="shell py-16">
          <h1 className="sr-only">Profile</h1>
          <EmptyState
            icon={LogIn}
            title="Sign in to edit your profile"
            description="Your profile stores your display name, avatar, and bio."
            action={
              <Link to="/login">
                <Button>Sign in</Button>
              </Link>
            }
          />
        </main>
        <SiteFooter />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="shell max-w-4xl py-10 md:py-14">
        <div className="mb-8">
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
            {profile ? "Profile" : "Set up your profile"}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Signed in as {user.email}
          </p>
        </div>

        {profileError && (
          <div
            role="alert"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-md border border-border/60 bg-card px-3 py-2 text-sm text-muted-foreground"
          >
            <span>Your profile could not be loaded. {profileError}</span>
            <Button variant="outline" size="sm" onClick={() => void refreshProfile()}>
              Retry
            </Button>
          </div>
        )}

        <form
          onSubmit={handleSave}
          className="space-y-8 rounded-lg border border-border/60 bg-card p-5 sm:p-6"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <Avatar className="h-20 w-20">
              <AvatarImage src={formData.avatar_url || undefined} alt="" />
              <AvatarFallback className="bg-secondary">
                <User className="h-7 w-7 text-muted-foreground" aria-hidden="true" />
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="text-sm font-medium">
                {formData.display_name || formData.username || "Your profile"}
              </p>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {formData.username ? `@${formData.username}` : "Choose a username and avatar."}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-3 gap-2"
                onClick={generateRandomAvatar}
                disabled={avatarsLoading || anilistAvatars.length === 0}
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Random avatar
              </Button>
            </div>
          </div>

          <div>
            <p className="mb-2 text-sm font-medium">Avatar</p>
            {avatarsLoading ? (
              <div className="grid grid-cols-5 gap-2 sm:grid-cols-8">
                {Array.from({ length: 16 }).map((_, index) => (
                  <div key={index} className="aspect-square rounded-full shimmer" />
                ))}
              </div>
            ) : anilistAvatars.length > 0 ? (
              <div className="grid grid-cols-5 gap-2 sm:grid-cols-8">
                {anilistAvatars.map((avatar, index) => {
                  const selected = formData.avatar_url === avatar;
                  return (
                    <button
                      key={avatar}
                      type="button"
                      onClick={() =>
                        setFormData((previous) => ({ ...previous, avatar_url: avatar }))
                      }
                      aria-label={`Use avatar ${index + 1}`}
                      aria-pressed={selected}
                      className={`aspect-square overflow-hidden rounded-full border transition-colors ${
                        selected
                          ? "border-foreground ring-2 ring-foreground ring-offset-2 ring-offset-card"
                          : "border-border/60 hover:border-border"
                      }`}
                    >
                      <PosterImage src={avatar} alt="" />
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Avatars are unavailable right now. You can still save your profile.
              </p>
            )}
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="username">Username</Label>
              <Input
                id="username"
                value={formData.username}
                onChange={(event) => {
                  setFormData((previous) => ({ ...previous, username: event.target.value }));
                  setUsernameError(null);
                }}
                onBlur={() => {
                  if (formData.username.trim()) void checkUsernameAvailability(formData.username);
                }}
                placeholder="unique_username"
                required
                aria-describedby={usernameError ? "username-error" : undefined}
              />
              {checkingUsername && (
                <p className="text-xs text-muted-foreground">Checking availability…</p>
              )}
              {usernameError && (
                <p id="username-error" role="alert" className="text-xs text-destructive">
                  {usernameError}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="display_name">Display name</Label>
              <Input
                id="display_name"
                value={formData.display_name}
                onChange={(event) =>
                  setFormData((previous) => ({ ...previous, display_name: event.target.value }))
                }
                placeholder="How your name appears"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="gender">Gender</Label>
              <Select
                value={formData.gender || undefined}
                onValueChange={(value) =>
                  setFormData((previous) => ({ ...previous, gender: value as Gender }))
                }
              >
                <SelectTrigger id="gender">
                  <SelectValue placeholder="Prefer not to say" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="male">Male</SelectItem>
                  <SelectItem value="female">Female</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="bio">Bio</Label>
            <Textarea
              id="bio"
              value={formData.bio}
              onChange={(event) =>
                setFormData((previous) => ({ ...previous, bio: event.target.value }))
              }
              placeholder="A short introduction"
              className="min-h-[104px]"
            />
          </div>

          <div className="flex flex-col gap-3 border-t border-border/60 pt-6 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-muted-foreground">
              Your username is visible on comments and mentions.
            </p>
            <Button
              type="submit"
              disabled={saving || !formData.username.trim() || !!usernameError}
              className="gap-2 sm:w-auto"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Saving…
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" aria-hidden="true" />
                  Save profile
                </>
              )}
            </Button>
          </div>
        </form>
      </main>

      <SiteFooter />
    </div>
  );
}
