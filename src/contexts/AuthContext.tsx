import React, { createContext, useContext, useEffect, useState, useCallback, useMemo, useRef } from "react";
import { User, Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

type AppRole = "admin" | "clinic";

/** Shape used by Sidebar and Settings for display name + email */
export interface DisplayUser {
  firstName: string;
  lastName: string;
  email: string;
  imageUrl: string | null;
  displayName?: string;
}

function parseFullName(fullName: string | null, email: string): { firstName: string; lastName: string } {
  if (fullName?.trim()) {
    const parts = fullName.trim().split(/\s+/);
    const firstName = parts[0] ?? "";
    const lastName = parts.slice(1).join(" ") ?? "";
    return { firstName, lastName };
  }
  const local = email?.split("@")[0]?.trim();
  if (local) return { firstName: local, lastName: "" };
  return { firstName: "User", lastName: "" };
}

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  userRole: AppRole | null;
  clinicId: string | null;
  clinicName: string | null;
  profile: { fullName: string | null } | null;
  displayUser: DisplayUser | null;
  loading: boolean;
  roleLoading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp: (email: string, password: string, fullName?: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [userRole, setUserRole] = useState<AppRole | null>(null);
  const [clinicId, setClinicId] = useState<string | null>(null);
  const [clinicName, setClinicName] = useState<string | null>(null);
  const [profile, setProfile] = useState<{ fullName: string | null } | null>(null);
  const [loading, setLoading] = useState(true);
  const [roleLoading, setRoleLoading] = useState(true);
  const hasLoadedRoleOnce = useRef(false);

  const fetchUserMeta = useCallback((userId: string) => {
    // Only show loading spinner on first load, not on token refreshes
    if (!hasLoadedRoleOnce.current) {
      setRoleLoading(true);
    }
    Promise.resolve(
      supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userId)
        .maybeSingle()
    ).then(({ data, error }) => {
      if (error) console.error("Failed to fetch role:", error.message);
      setUserRole((data?.role as AppRole) ?? null);
      hasLoadedRoleOnce.current = true;
      setRoleLoading(false);
    }).catch(() => {
      hasLoadedRoleOnce.current = true;
      setRoleLoading(false);
    });

    // Fetch profile (full_name, clinic_id)
    supabase
      .from("profiles")
      .select("full_name, clinic_id")
      .eq("user_id", userId)
      .maybeSingle()
      .then(({ data }) => {
        setProfile(data ? { fullName: data.full_name ?? null } : null);
        const cid = data?.clinic_id ?? null;
        setClinicId(cid);

        if (cid) {
          supabase
            .from("clinics")
            .select("name")
            .eq("id", cid)
            .maybeSingle()
            .then(({ data: clinic }) => {
              setClinicName(clinic?.name ?? null);
            });
        } else {
          setClinicName(null);
        }
      });
  }, []);

  // Use a ref to access current user in event handler without causing effect re-runs
  const userRef = React.useRef<User | null>(null);
  userRef.current = user;

  useEffect(() => {
    let mounted = true;

    // Set up auth state listener FIRST
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (!mounted) return;
        setSession(session);
        setUser(session?.user ?? null);

        if (session?.user) {
          // Defer Supabase calls to avoid deadlock
          setTimeout(() => {
            if (mounted) fetchUserMeta(session.user.id);
          }, 0);
        } else {
          setUserRole(null);
          setClinicId(null);
          setProfile(null);
          setClinicName(null);
          setRoleLoading(false);
        }
        setLoading(false);
      }
    );

    // THEN check for existing session
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!mounted) return;
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        setTimeout(() => {
          if (mounted) fetchUserMeta(session.user.id);
        }, 0);
      }
      setLoading(false);
    });

    const handleProfileUpdated = () => {
      const currentUser = userRef.current;
      if (currentUser) fetchUserMeta(currentUser.id);
    };
    window.addEventListener("profile-updated", handleProfileUpdated);

    return () => {
      mounted = false;
      subscription.unsubscribe();
      window.removeEventListener("profile-updated", handleProfileUpdated);
    };
  }, [fetchUserMeta]); // removed `user` dependency

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error as Error | null };
  }, []);

  const signUp = useCallback(async (email: string, password: string, fullName?: string) => {
    const redirectUrl = `${window.location.origin}/`;
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: redirectUrl,
        data: fullName ? { full_name: fullName } : undefined,
      },
    });
    return { error: error as Error | null };
  }, []);

  const signOutFn = useCallback(async () => {
    await supabase.auth.signOut();
    setUser(null);
    setSession(null);
    setUserRole(null);
    setClinicId(null);
    setProfile(null);
    setClinicName(null);
  }, []);

  const displayUser = useMemo((): DisplayUser | null => {
    if (!user?.email) return null;
    const { firstName, lastName } = parseFullName(profile?.fullName ?? null, user.email);
    const displayName =
      profile?.fullName?.trim() ? `${firstName} ${lastName}`.trim() : undefined;
    return {
      firstName,
      lastName,
      email: user.email,
      imageUrl: null,
      displayName,
    };
  }, [user?.email, profile?.fullName]);

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        userRole,
        clinicId,
        clinicName,
        profile,
        displayUser,
        loading,
        roleLoading,
        signIn,
        signUp,
        signOut: signOutFn,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
