import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pozele documentelor făcute cu telefonul trec ușor de 1 MB (limita implicită).
  experimental: { serverActions: { bodySizeLimit: "10mb" } },
};

export default nextConfig;
