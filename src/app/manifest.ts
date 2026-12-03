import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SalubMediu",
    short_name: "SalubMediu",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f7f5",
    theme_color: "#166534",
    lang: "ro",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
