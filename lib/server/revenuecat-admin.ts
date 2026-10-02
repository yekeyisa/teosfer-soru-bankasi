import "server-only";

const REVENUECAT_V1_BASE_URL = "https://api.revenuecat.com/v1";

function requireRevenueCatSecretKey() {
  const key = process.env.REVENUECAT_SECRET_API_KEY?.trim();
  if (!key) {
    throw new Error("RevenueCat server secret API key eksik.");
  }
  return key;
}

export async function deleteRevenueCatCustomer(appUserId: string) {
  if (!appUserId.trim()) {
    throw new Error("RevenueCat App User ID zorunludur.");
  }

  const secretKey = requireRevenueCatSecretKey();
  const response = await fetch(
    `${REVENUECAT_V1_BASE_URL}/subscribers/${encodeURIComponent(appUserId)}`,
    {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    }
  );

  // RevenueCat documents both 200 and 404 as retry-safe successful
  // outcomes for an "ensure customer deleted" flow.
  if (response.status === 200 || response.status === 404) {
    return;
  }

  throw new Error(`RevenueCat müşteri silme isteği başarısız (${response.status}).`);
}
