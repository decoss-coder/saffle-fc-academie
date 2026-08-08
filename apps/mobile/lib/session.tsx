import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { getSupabase, isSupabaseConfigured } from "./supabase";

export type UserRole =
  | "admin"
  | "president"
  | "board"
  | "treasurer"
  | "coach"
  | "parent"
  | "player_formation"
  | "player_team_a"
  | "communication"
  | "logistics";

export type Profile = {
  full_name: string | null;
  role: UserRole;
  phone: string | null;
};

type SessionState = {
  loading: boolean;
  session: Session | null;
  profile: Profile | null;
};

const SessionContext = createContext<SessionState>({
  loading: true,
  session: null,
  profile: null,
});

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({
    loading: true,
    session: null,
    profile: null,
  });

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      setState({ loading: false, session: null, profile: null });
      return;
    }

    const supabase = getSupabase();
    let active = true;

    async function loadProfile(session: Session | null) {
      if (!session) {
        if (active) setState({ loading: false, session: null, profile: null });
        return;
      }
      const { data } = await supabase
        .from("profiles")
        .select("full_name, role, phone")
        .eq("id", session.user.id)
        .maybeSingle();
      if (active) {
        setState({
          loading: false,
          session,
          profile: (data as Profile) ?? { full_name: null, role: "parent", phone: null },
        });
      }
    }

    supabase.auth.getSession().then(({ data }) => loadProfile(data.session));

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      loadProfile(session);
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  return <SessionContext.Provider value={state}>{children}</SessionContext.Provider>;
}

export function useSession() {
  return useContext(SessionContext);
}
