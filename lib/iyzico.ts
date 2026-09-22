import "server-only";

import Iyzipay from "iyzipay";

import { requireIyzicoConfig } from "@/lib/server/commerce";

export function createIyzicoClient() {
  const { iyzicoApiKey, iyzicoSecretKey, iyzicoUri } = requireIyzicoConfig();

  return new Iyzipay({
    apiKey: iyzicoApiKey,
    secretKey: iyzicoSecretKey,
    uri: iyzicoUri,
  });
}
