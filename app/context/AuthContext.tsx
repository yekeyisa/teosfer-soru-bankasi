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

import {
  clearUserSessionStorage,
  resolveCanonicalExam,
  type CanonicalExamType,
} from "@/lib/exam-type";
import { ensureRevenueCatUser } from "@/lib/mobile/revenuecat";
import { supabase } from "@/lib/supabaseClient";

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  credits: number;
  role?: string;
  is_premium?: boolean;

  exam_type?: CanonicalExamType | null;
  raw_exam_type?: string | null;
  onboarding_completed?: boolean | null;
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
  profileLoading: boolean;
  profileError: boolean;
  refreshProfile: () => Promise<void>;
  syncProfileExamType: (exam: CanonicalExamType) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  profile: null,
  loading: true,
  profileLoading: false,
  profileError: false,
  refreshProfile: async () => {},
  syncProfileExamType: () => {},
  signOut: async () => {},
});

function normalizeLoadedProfile(raw: Record<string, unknown>): Profile {
  const rawExam =
    typeof raw.exam_type === "string" ? raw.exam_type : null;

  return {
    ...(raw as unknown as Profile),
    raw_exam_type: rawExam,
    exam_type: resolveCanonicalExam(rawExam),
  };
}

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
  const [profileLoading, setProfileLoading] =
    useState(false);
  const [profileError, setProfileError] =
    useState(false);

  const activeUserIdRef = useRef<string | null>(null);
  const profileRequestRef = useRef(0);

  const setActiveUser = useCallback((userId: string | null) => {
    if (activeUserIdRef.current !== userId) {
      const hadActiveUser = activeUserIdRef.current !== null;
      activeUserIdRef.current = userId;
      profileRequestRef.current += 1;
      setProfile(null);
      setProfileError(false);
      setProfileLoading(Boolean(userId));

      if (!userId && hadActiveUser) {
        clearUserSessionStorage();
      }
    }
  }, []);

  const syncPremiumStatus = useCallback(async (): Promise<{
    success?: boolean;
    isPremium?: boolean;
    grantsCreated?: number;
    creditsAdded?: number;
  } | null> => {
    try {
      const response = await fetch("/api/premium/sync", {
        method: "POST",
      });
      if (!response.ok) return null;
      return (await response.json().catch(() => null)) as {
        success?: boolean;
        isPremium?: boolean;
        grantsCreated?: number;
        creditsAdded?: number;
      } | null;
    } catch (error) {
      console.error(
        "Premium senkronizasyon hatası:",
        error
      );
      return null;
    }
  }, []);

  const loadProfile = useCallback(async (
    userId: string
  ): Promise<Profile | null> => {
    if (activeUserIdRef.current !== userId) {
      return null;
    }

    const requestId = ++profileRequestRef.current;
    setProfileLoading(true);
    setProfileError(false);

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
        return null;
      }

      if (error) {
        console.error(
          "Profil yükleme hatası:",
          error
        );
        setProfileError(true);
        setProfileLoading(false);

        return null;
      }

      if (data) {
        const nextProfile = normalizeLoadedProfile(
          data as Record<string, unknown>
        );
        setProfile(nextProfile);
        setProfileError(false);
        setProfileLoading(false);
        return nextProfile;
      }

      setProfileError(true);
      setProfileLoading(false);
      return null;
    } catch (error) {
      if (
        activeUserIdRef.current === userId &&
        profileRequestRef.current === requestId
      ) {
        setProfileError(true);
        setProfileLoading(false);
      }

      console.error(
        "Profil yükleme beklenmeyen hata:",
        error
      );

      return null;
    }
  }, []);

  const fetchProfile = useCallback(async (
    userId: string
  ) => {
    const loadedProfile = await loadProfile(userId);

    if (!loadedProfile || activeUserIdRef.current !== userId) {
      return;
    }

    /*
     * Premium senkronizasyonu uygulamanın
     * açılmasını bekletmez; yalnızca kredi/üyelik
     * değiştiyse profil tekrar çekilir.
     */
    void (async () => {
      if (activeUserIdRef.current !== userId) {
        return;
      }
      const syncResult = await syncPremiumStatus();
      if (!syncResult || activeUserIdRef.current !== userId) {
        return;
      }
      const hasCreditGrant =
        (syncResult.grantsCreated ?? 0) > 0 ||
        (syncResult.creditsAdded ?? 0) > 0;
      const premiumStatusChanged =
        typeof syncResult.isPremium === "boolean" &&
        syncResult.isPremium !== Boolean(loadedProfile.is_premium);

      if (hasCreditGrant || premiumStatusChanged) {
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
          setProfileLoading(false);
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

    let subscription: { unsubscribe: () => void } | null = null;
    try {
      const { data } = supabase.auth.onAuthStateChange(
        (
          event: AuthChangeEvent,
          newSession: Session | null
        ) => {
          if (!mounted) {
            return;
          }

          authEventObserved = true;
          if (event === "SIGNED_OUT" || !newSession?.user) {
            clearUserSessionStorage();
          }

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
            setProfileLoading(false);
          }

          setLoading(false);
        }
      );
      subscription = data.subscription;
    } catch (error) {
      console.error("Auth dinleyici kurulum hatası:", error);
    }

    return () => {
      mounted = false;
      activeUserIdRef.current = null;
      profileRequestRef.current += 1;
      subscription?.unsubscribe();
    };
  }, [fetchProfile, setActiveUser]);

  const refreshProfileUserId = user?.id;

  const refreshProfile = useCallback(async () => {
    if (!refreshProfileUserId) {
      setProfile(null);
      setProfileLoading(false);
      return;
    }

    await loadProfile(refreshProfileUserId);
  }, [loadProfile, refreshProfileUserId]);

  const syncProfileExamType = useCallback((exam: CanonicalExamType) => {
    setProfile((current) => {
      if (!current) return current;
      return {
        ...current,
        exam_type: exam,
        raw_exam_type: exam,
        onboarding_completed: true,
      };
    });
  }, []);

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
       * Önce client auth state ve kullanıcıya ait localStorage temizlenir,
       * sonra tam sayfa navigasyonu yapılır.
       */
      clearUserSessionStorage();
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
        profileLoading,
        profileError,
        refreshProfile,
        syncProfileExamType,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () =>
  useContext(AuthContext);
