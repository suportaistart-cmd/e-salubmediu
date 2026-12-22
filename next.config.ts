import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pozele se micșorează în browser sub 1 MB; limita de 4 MB lasă loc PDF-urilor scanate.
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  // Fonturile cu diacritice pentru dosarul PDF.
  outputFileTracingIncludes: { "/f/[[]firma[]]/dosar/pdf": ["./src/assets/fonts/*.ttf"] },
};

export default nextConfig;
