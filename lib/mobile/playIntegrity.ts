"use client";

import {
  Capacitor,
  registerPlugin,
} from "@capacitor/core";

type PlayIntegrityPlugin = {
  prepare(): Promise<{
    ready: boolean;
  }>;

  requestToken(options: {
    requestHash: string;
  }): Promise<{
    token: string;
  }>;
};

const PlayIntegrity =
  registerPlugin<PlayIntegrityPlugin>(
    "PlayIntegrity"
  );

let preparationPromise:
  Promise<void> | null =
  null;

export function isAndroidPlayIntegrityAvailable() {
  return (
    Capacitor.isNativePlatform() &&
    Capacitor.getPlatform() === "android"
  );
}

async function sha256Base64Url(
  value: string
) {
  const encoded =
    new TextEncoder().encode(value);

  const digest =
    await crypto.subtle.digest(
      "SHA-256",
      encoded
    );

  const bytes =
    new Uint8Array(digest);

  let binary = "";

  for (const byte of bytes) {
    binary +=
      String.fromCharCode(byte);
  }

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

export async function preparePlayIntegrity() {
  if (!isAndroidPlayIntegrityAvailable()) {
    return;
  }

  if (!preparationPromise) {
    preparationPromise =
      PlayIntegrity
        .prepare()
        .then((result) => {
          if (!result.ready) {
            throw new Error(
              "Play Integrity hazırlanamadı."
            );
          }
        })
        .catch((error) => {
          preparationPromise = null;
          throw error;
        });
  }

  await preparationPromise;
}

export async function requestPlayIntegrityToken(
  requestPayload: string
) {
  if (!isAndroidPlayIntegrityAvailable()) {
    return null;
  }

  if (!requestPayload.trim()) {
    throw new Error(
      "Play Integrity request payload boş olamaz."
    );
  }

  await preparePlayIntegrity();

  const requestHash =
    await sha256Base64Url(
      requestPayload
    );

  const result =
    await PlayIntegrity.requestToken({
      requestHash,
    });

  if (!result.token) {
    throw new Error(
      "Play Integrity token alınamadı."
    );
  }

  return {
    token: result.token,
    requestHash,
  };
}

export type PlayIntegrityServerEvaluation = {
  validRequest: boolean;
  packageMatch: boolean;
  hashMatch: boolean;
  fresh: boolean;
  playRecognized: boolean;
  licensed: boolean;
  meetsDeviceIntegrity: boolean;
};

export type PlayIntegrityServerResult = {
  success: boolean;
  trusted: boolean;
  evaluation: PlayIntegrityServerEvaluation;
};

export async function verifyPlayIntegrityWithServer(
  accessToken: string,
  requestPayload: string
): Promise<PlayIntegrityServerResult | null> {
  if (!isAndroidPlayIntegrityAvailable()) {
    return null;
  }

  const normalizedAccessToken =
    String(accessToken ?? "").trim();

  if (!normalizedAccessToken) {
    throw new Error(
      "Play Integrity doğrulaması için oturum tokenı gerekli."
    );
  }

  const integrity =
    await requestPlayIntegrityToken(
      requestPayload
    );

  if (!integrity) {
    return null;
  }

  const response =
    await fetch(
      "/api/play-integrity/verify",
      {
        method: "POST",
        headers: {
          "Content-Type":
            "application/json",
          Authorization:
            `Bearer ${normalizedAccessToken}`,
        },
        body: JSON.stringify({
          integrityToken:
            integrity.token,
          requestPayload,
        }),
        cache: "no-store",
      }
    );

  const result =
    (await response
      .json()
      .catch(() => null)) as
      | (
          PlayIntegrityServerResult & {
            error?: string;
          }
        )
      | null;

  if (
    !response.ok ||
    !result
  ) {
    throw new Error(
      result?.error ||
        "Play Integrity doğrulaması tamamlanamadı."
    );
  }

  return result;
}

