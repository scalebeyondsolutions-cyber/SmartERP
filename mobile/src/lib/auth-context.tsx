import type { Session } from "@supabase/supabase-js";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type PropsWithChildren,
} from "react";
import { supabase } from "./supabase";

type AuthContextValue = {
  session: Session | null;
  ready: boolean;
  sessionError: string | null;
};

const AuthContext = createContext<AuthContextValue>({
  session: null,
  ready: false,
  sessionError: null,
});

export function AuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(!supabase);
  const [sessionError, setSessionError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) return;

    let active = true;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      setSessionError(null);
      setReady(true);
    });

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setSessionError("Unable to restore your saved session. Please sign in again.");
          setSession(null);
        } else {
          setSession(data.session);
        }
        setReady(true);
      })
      .catch(() => {
        if (!active) return;
        setSessionError("Unable to restore your saved session. Please sign in again.");
        setReady(true);
      });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  return (
    <AuthContext.Provider value={{ session, ready, sessionError }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
