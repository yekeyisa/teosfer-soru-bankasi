import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["iyzipay"],

  allowedDevOrigins: [
    "10.0.2.2",
  ],
};

export default nextConfig;