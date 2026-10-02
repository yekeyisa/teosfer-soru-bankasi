"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
} from "react";

import type {
  User,
  Session,
  AuthChangeEvent,
} from "@supabase/supabase-js";

import { ensureRevenueCatUser } from "@/lib/mobile/revenuecat";
// @ts-ignore
import { supabase } from "@/lib/supabaseClient";

interface Profile {
  id: string;
  email: string;
  full_name: string;
  credits: number;
  role?: string;
  is_premium?: boolean;

  exam_type?: string | null;
  target_score?: number | null;
  daily_minutes_target?: number | null;
  daily_study_hours?: number | null;
  weekly_study_days?: number | null;
  streak_days?: number | null;
  last_study_date?: string | null;
  avatar_url?: string | null;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  profile: null,
  loading: true,
  refreshProfile: async () => {},
  signOut: async () => {},
});

export function AuthProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [user, setUser] =
    useState<User | null>(null);

  const [session, setSession] =
    useState<Session | null>(null);

  const [profile, setProfile] =
    useState<Profile | null>(null);

  const [loading, setLoading] =
    useState(true);
  const activeUserIdRef = useRef<string | null>(null);
  const profileRequestRef = useRef(0);

  const setActiveUser = useCallback((userId: string | null) => {
    if (activeUserIdRef.current !== userId) {
      activeUserIdRef.current = userId;
      profileRequestRef.current += 1;
      setProfile(null);
    }
  }, []);

  const syncPremiumStatus = useCallback(async () => {
    try {
      await fetch("/api/premium/sync", {
        method: "POST",
      });
    } catch (error) {
      console.error(
        "Premium senkronizasyon hatası:",
        error
      );
    }
  }, []);

  const loadProfile = useCallback(async (
    userId: string
  ) => {
    if (activeUserIdRef.current !== userId) {
      return false;
    }

    const requestId = ++profileRequestRef.current;
    try {
      const {
        data,
        error,
      } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", userId)
        .single();

      if (
        activeUserIdRef.current !== userId ||
        profileRequestRef.current !== requestId
      ) {
        return false;
      }

      if (error) {
        console.error(
          "Profil yükleme hatası:",
          error
        );

        return false;
      }

      if (data) {
        setProfile(data as Profile);
      }

      return true;
    } catch (error) {
      console.error(
        "Profil yükleme beklenmeyen hata:",
        error
      );

      return false;
    }
  }, []);

  const fetchProfile = useCallback(async (
    userId: string
  ) => {
    const loaded = await loadProfile(userId);

    if (!loaded || activeUserIdRef.current !== userId) {
      return;
    }

    /*
     * Premium senkronizasyonu uygulamanın
     * açılmasını bekletmez.
     */
    void (async () => {
      if (activeUserIdRef.current !== userId) {
        return;
      }
      await syncPremiumStatus();
      if (activeUserIdRef.current === userId) {
        await loadProfile(userId);
      }
    })();
  }, [loadProfile, syncPremiumStatus]);

  useEffect(() => {
    let mounted = true;
    let authEventObserved = false;

    /*
     * getSession() and onAuthStateChange can report the same user
     * consecutively during application startup.
     */
    let hydratedUserId: string | null = null;

    const hydrateUser = (
      userId: string
    ) => {
      if (
        !mounted ||
        hydratedUserId === userId
      ) {
        return;
      }

      hydratedUserId = userId;

      void ensureRevenueCatUser(
        userId
      ).catch((error) => {
        console.warn(
          "RevenueCat kullan\u0131c\u0131 e\u015fleme uyar\u0131s\u0131:",
          error
        );
      });

      setTimeout(() => {
        if (
          !mounted ||
          hydratedUserId !== userId
        ) {
          return;
        }

        void fetchProfile(userId);
      }, 0);
    };

    const initializeAuth = async () => {
      try {
        const {
          data,
          error,
        } =
          await supabase.auth.getSession();

        if (!mounted || authEventObserved) {
          return;
        }

        if (error) {
          console.error(
            "Oturum yükleme hatası:",
            error
          );

          setActiveUser(null);
          setSession(null);
          setUser(null);
          setProfile(null);

          return;
        }

        const currentSession =
          data?.session ?? null;

        setActiveUser(currentSession?.user.id ?? null);
        setSession(currentSession);

        setUser(
          currentSession?.user ?? null
        );

        if (currentSession?.user) {
          /*
           * Android native uygulamada Supabase UUID, RevenueCat App User ID
           * olarak kullanılır. SDK/anahtar henüz kurulmadıysa bu çağrı sessizce
           * hazır-değil durumu döndürür; web oturumunu bloklamaz.
           */
          hydrateUser(
            currentSession.user.id
          );
        } else {
          setProfile(null);
        }
      } catch (error) {
        if (!mounted || authEventObserved) {
          return;
        }

        console.error(
          "Auth başlangıç hatası:",
          error
        );

        setActiveUser(null);
        setSession(null);
        setUser(null);
        setProfile(null);
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    void initializeAuth();

    const {
      data: { subscription },
    } =
      supabase.auth.onAuthStateChange(
        (
          _event: AuthChangeEvent,
          newSession: Session | null
        ) => {
          if (!mounted) {
            return;
          }

          authEventObserved = true;
          setActiveUser(newSession?.user.id ?? null);
          setSession(newSession);

          setUser(
            newSession?.user ?? null
          );

          /*
           * Auth callback içinde Supabase
           * sorgusu await edilmez.
           */
          if (newSession?.user) {
            const userId =
              newSession.user.id;

            // RevenueCat logout çağrısı bilerek yapılmaz: yalnız custom UUID
            // kimlikleri kullanılır. Hesap değişiminde logIn(new UUID) güvenli
            // biçimde aktif kullanıcıyı değiştirir ve anonim ID üretmez.
            hydrateUser(userId);
          } else {
            hydratedUserId = null;
            setProfile(null);
          }

          setLoading(false);
        }
      );

    return () => {
      mounted = false;
      activeUserIdRef.current = null;
      profileRequestRef.current += 1;
      subscription.unsubscribe();
    };
  }, [fetchProfile, setActiveUser]);

  const refreshProfileUserId = user?.id;

  const refreshProfile = useCallback(async () => {
    if (!refreshProfileUserId) {
      setProfile(null);
      return;
    }

    await loadProfile(refreshProfileUserId);
  }, [loadProfile, refreshProfileUserId]);

  const signOut = async () => {
    setLoading(true);

    try {
      const { error } = await supabase.auth.signOut({
        scope: "local",
      });

      if (error) {
        throw error;
      }

      /*
       * Logout tamamlanmadan /sign-in'e gitmek,
       * proxy'nin eski auth cookie'sini görüp kullanıcıyı
       * tekrar /panel'e göndermesine yol açabilir.
       *
       * Önce client auth state kesin olarak temizlenir,
       * sonra tam sayfa navigasyonu yapılır.
       */
      setActiveUser(null);
      setSession(null);
      setUser(null);
      setProfile(null);

      window.location.replace("/sign-in");
    } catch (error) {
      console.error("Çıkış yapılamadı:", error);
      setLoading(false);
      throw error;
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        loading,
        refreshProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () =>
  useContext(AuthContext);
