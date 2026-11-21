import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Bol ke Order",
    short_name: "Bol ke Order",
    description: "Kirana reorder by voice",
    start_url: "/store",
    display: "standalone",
    lang: "en",
    background_color: "#f5f5f4",
    theme_color: "#059669",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
