import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // sharp (deck images) loads native binaries at runtime, so it must not be bundled.
  serverExternalPackages: ["sharp"],
};

export default nextConfig;
