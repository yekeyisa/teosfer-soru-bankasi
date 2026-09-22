import type { CapacitorConfig } from "@capacitor/cli";

const remoteUrl = process.env.CAPACITOR_SERVER_URL?.trim();

const config: CapacitorConfig = {
  appId: "com.teosfer.app",
  appName: "Teosfer",
  webDir: "public",

  server: remoteUrl
    ? {
        url: remoteUrl,
        androidScheme: "https",
        cleartext: remoteUrl.startsWith("http://"),
      }
    : {
        androidScheme: "https",
      },
};

export default config;