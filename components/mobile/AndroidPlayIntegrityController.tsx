"use client";

import {
  useEffect,
  useRef,
} from "react";

import {
  useAuth,
} from "@/app/context/AuthContext";

import {
  isAndroidPlayIntegrityAvailable,
  verifyPlayIntegrityWithServer,
} from "@/lib/mobile/playIntegrity";

export default function AndroidPlayIntegrityController() {
  const {
    user,
    session,
  } = useAuth();

  const checkedSessionRef =
    useRef<string | null>(null);

  useEffect(() => {
    if (
      !user?.id ||
      !session?.access_token ||
      !isAndroidPlayIntegrityAvailable()
    ) {
      return;
    }

    if (
      checkedSessionRef.current ===
      session.access_token
    ) {
      return;
    }

    checkedSessionRef.current =
      session.access_token;

    const requestPayload =
      JSON.stringify({
        purpose:
          "android-session-check",
        userId:
          user.id,
        timestamp:
          Date.now(),
      });

    void verifyPlayIntegrityWithServer(
      session.access_token,
      requestPayload
    )
      .then((result) => {
        console.info(
          "Play Integrity sonucu:",
          result
        );
      })
      .catch((error) => {
        console.warn(
          "Play Integrity doğrulama uyarısı:",
          error
        );
      });
  }, [
    session?.access_token,
    user?.id,
  ]);

  return null;
}
