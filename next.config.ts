import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pozele se micșorează în browser sub 1 MB; limita de 4 MB lasă loc PDF-urilor scanate.
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
};

export default nextConfig;
