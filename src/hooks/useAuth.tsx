import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { AuthContext, type Profile } from "./auth-context";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const mountedRef = useRef(true);
  // `onAuthStateChange` and `getSession` both report the initial session, so
  // remember which user the profile request already covers.
  const profileUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const fetchProfile = useCallback(async (userId: string, force = false) => {
    if (!force && profileUserIdRef.current === userId) return;
    profileUserIdRef.current = userId;

    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();

    if (!mountedRef.current) return;
    if (error) {
      profileUserIdRef.current = null;
      setProfileError(error.message);
      // Keep any profile already displayed instead of blanking the account menu.
      return;
    }
    setProfileError(null);
    setProfile((data as Profile | null) ?? null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (user) await fetchProfile(user.id, true);
  }, [user, fetchProfile]);

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mountedRef.current) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      setLoading(false);

      if (nextSession?.user) {
        void fetchProfile(nextSession.user.id);
      } else {
        profileUserIdRef.current = null;
        setProfile(null);
        setProfileError(null);
      }
    });

    void supabase.auth
      .getSession()
      .then(({ data: { session: initialSession }, error }) => {
        if (!mountedRef.current) return;
        if (error) setProfileError(error.message);
        setSession(initialSession);
        setUser(initialSession?.user ?? null);
        if (initialSession?.user) {
          void fetchProfile(initialSession.user.id);
        }
        setLoading(false);
      })
      .catch(() => {
        if (mountedRef.current) setLoading(false);
      });

    return () => subscription.unsubscribe();
  }, [fetchProfile]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    profileUserIdRef.current = null;
    setProfile(null);
    setProfileError(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, session, profile, loading, profileError, signOut, refreshProfile }}
    >
      {children}
    </AuthContext.Provider>
  );
}
