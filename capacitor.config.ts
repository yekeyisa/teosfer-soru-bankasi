import type { CapacitorConfig } from "@capacitor/cli";

const isDevelopment =
  process.env.CAPACITOR_ENV === "development";

const serverUrl = isDevelopment
  ? process.env.CAPACITOR_DEV_SERVER_URL?.trim() ||
    "http://10.0.2.2:3000"
  : process.env.CAPACITOR_SERVER_URL?.trim() || "https://teosfer-soru-bankasi.vercel.app";

if (!isDevelopment && serverUrl && !serverUrl.startsWith("https://")) {
  throw new Error("Production uygulama adresi HTTPS olmalıdır.");
}

const config: CapacitorConfig = {
  appId: "com.teosfer.app",
  appName: "Teosfer",
  webDir: "public",

  ...(serverUrl
    ? {
        server: {
          url: serverUrl,
          androidScheme: serverUrl.startsWith("https://")
            ? "https"
            : "http",
          cleartext: serverUrl.startsWith("http://"),
        },
      }
    : {}),
};

export default config;