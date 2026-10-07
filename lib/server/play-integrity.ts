import "server-only";

import {
  createHash,
} from "node:crypto";

import {
  ExternalAccountClient,
} from "google-auth-library";

import {
  getVercelOidcToken,
} from "@vercel/oidc";

export const PLAY_INTEGRITY_PACKAGE_NAME =
  "com.teosfer.app";

const GCP_PROJECT_NUMBER =
  "42126321586";

const GCP_WORKLOAD_IDENTITY_POOL_ID =
  "teosfer-vercel";

const GCP_WORKLOAD_IDENTITY_PROVIDER_ID =
  "vercel-teosfer";

const GCP_SERVICE_ACCOUNT_EMAIL =
  "teosfer-play-integrity@project-f6d8ce36-6dbe-478d-a19.iam.gserviceaccount.com";

const GCP_PROVIDER_RESOURCE =
  `projects/${GCP_PROJECT_NUMBER}` +
  `/locations/global` +
  `/workloadIdentityPools/${GCP_WORKLOAD_IDENTITY_POOL_ID}` +
  `/providers/${GCP_WORKLOAD_IDENTITY_PROVIDER_ID}`;

const GCP_EXTERNAL_ACCOUNT_AUDIENCE =
  `//iam.googleapis.com/${GCP_PROVIDER_RESOURCE}`;

const VERCEL_OIDC_AUDIENCE =
  `https://iam.googleapis.com/${GCP_PROVIDER_RESOURCE}`;

const PLAY_INTEGRITY_SCOPE =
  "https://www.googleapis.com/auth/playintegrity";

export function createPlayIntegrityGoogleAuthClient() {
  const client =
    ExternalAccountClient.fromJSON({
      type: "external_account",
      audience:
        GCP_EXTERNAL_ACCOUNT_AUDIENCE,

      subject_token_type:
        "urn:ietf:params:oauth:token-type:jwt",

      token_url:
        "https://sts.googleapis.com/v1/token",

      service_account_impersonation_url:
        "https://iamcredentials.googleapis.com/v1/" +
        "projects/-/serviceAccounts/" +
        encodeURIComponent(
          GCP_SERVICE_ACCOUNT_EMAIL
        ) +
        ":generateAccessToken",

      subject_token_supplier: {
        getSubjectToken: () =>
          getVercelOidcToken({
            audience:
              VERCEL_OIDC_AUDIENCE,
          }),
      },
    });

  if (!client) {
    throw new Error(
      "Google Workload Identity istemcisi oluşturulamadı."
    );
  }

  client.scopes = [
    PLAY_INTEGRITY_SCOPE,
  ];

  return client;
}

export type PlayIntegrityVerdict = {
  tokenPayloadExternal?: {
    requestDetails?: {
      requestPackageName?: string;
      requestHash?: string;
      timestampMillis?: string;
    };
    accountDetails?: {
      appLicensingVerdict?: string;
    };
    appIntegrity?: {
      appRecognitionVerdict?: string;
      packageName?: string;
      certificateSha256Digest?: string[];
      versionCode?: string;
    };
    deviceIntegrity?: {
      deviceRecognitionVerdict?: string[];
    };
  };
};

export async function decodePlayIntegrityToken(
  integrityToken: string
): Promise<PlayIntegrityVerdict> {
  const token =
    String(integrityToken ?? "").trim();

  if (!token) {
    throw new Error(
      "Play Integrity token boş olamaz."
    );
  }

  const authClient =
    createPlayIntegrityGoogleAuthClient();

  const accessTokenResponse =
    await authClient.getAccessToken();

  const accessToken =
    accessTokenResponse.token?.trim();

  if (!accessToken) {
    throw new Error(
      "Google erişim tokenı alınamadı."
    );
  }

  const endpoint =
    "https://playintegrity.googleapis.com/v1/" +
    encodeURIComponent(
      PLAY_INTEGRITY_PACKAGE_NAME
    ) +
    ":decodeIntegrityToken";

  const response =
    await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization:
          `Bearer ${accessToken}`,
        "Content-Type":
          "application/json",
      },
      body: JSON.stringify({
        integrity_token: token,
      }),
      cache: "no-store",
    });

  if (!response.ok) {
    const detail =
      await response.text();

    throw new Error(
      `Play Integrity doğrulama isteği başarısız (${response.status}): ${detail.slice(0, 500)}`
    );
  }

  return (
    await response.json()
  ) as PlayIntegrityVerdict;
}

export type PlayIntegrityEvaluation = {
  validRequest: boolean;
  packageMatch: boolean;
  hashMatch: boolean;
  fresh: boolean;
  playRecognized: boolean;
  licensed: boolean;
  meetsDeviceIntegrity: boolean;
};

export function evaluatePlayIntegrityVerdict(
  verdict: PlayIntegrityVerdict,
  options: {
    expectedRequestHash: string;
    maxAgeMs: number;
  }
): PlayIntegrityEvaluation {
  const payload =
    verdict.tokenPayloadExternal;

  const requestDetails =
    payload?.requestDetails;

  const appIntegrity =
    payload?.appIntegrity;

  const accountDetails =
    payload?.accountDetails;

  const deviceIntegrity =
    payload?.deviceIntegrity;

  const expectedRequestHash =
    String(
      options.expectedRequestHash ?? ""
    ).trim();

  const maxAgeMs =
    Number(options.maxAgeMs);

  if (
    !expectedRequestHash ||
    !Number.isFinite(maxAgeMs) ||
    maxAgeMs <= 0
  ) {
    throw new Error(
      "Play Integrity doğrulama parametreleri geçersiz."
    );
  }

  const packageMatch =
    requestDetails?.requestPackageName ===
      PLAY_INTEGRITY_PACKAGE_NAME;

  const hashMatch =
    requestDetails?.requestHash ===
      expectedRequestHash;

  const timestampMillis =
    Number(
      requestDetails?.timestampMillis
    );

  const ageMs =
    Date.now() - timestampMillis;

  const fresh =
    Number.isFinite(timestampMillis) &&
    ageMs >= 0 &&
    ageMs <= maxAgeMs;

  const playRecognized =
    appIntegrity?.appRecognitionVerdict ===
      "PLAY_RECOGNIZED" &&
    appIntegrity?.packageName ===
      PLAY_INTEGRITY_PACKAGE_NAME;

  const licensed =
    accountDetails?.appLicensingVerdict ===
      "LICENSED";

  const meetsDeviceIntegrity =
    Array.isArray(
      deviceIntegrity?.deviceRecognitionVerdict
    ) &&
    deviceIntegrity
      .deviceRecognitionVerdict
      .includes(
        "MEETS_DEVICE_INTEGRITY"
      );

  return {
    validRequest:
      packageMatch &&
      hashMatch &&
      fresh,

    packageMatch,
    hashMatch,
    fresh,
    playRecognized,
    licensed,
    meetsDeviceIntegrity,
  };
}

export function hashPlayIntegrityRequestPayload(
  requestPayload: string
) {
  const payload =
    String(requestPayload ?? "");

  if (!payload) {
    throw new Error(
      "Play Integrity request payload boş olamaz."
    );
  }

  return createHash("sha256")
    .update(payload, "utf8")
    .digest("base64url");
}

export async function verifyPlayIntegrityRequest(
  input: {
    integrityToken: string;
    requestPayload: string;
    maxAgeMs?: number;
  }
) {
  const expectedRequestHash =
    hashPlayIntegrityRequestPayload(
      input.requestPayload
    );

  const verdict =
    await decodePlayIntegrityToken(
      input.integrityToken
    );

  const evaluation =
    evaluatePlayIntegrityVerdict(
      verdict,
      {
        expectedRequestHash,
        maxAgeMs:
          input.maxAgeMs ??
          120_000,
      }
    );

  return {
    verdict,
    evaluation,
    expectedRequestHash,
  };
}

