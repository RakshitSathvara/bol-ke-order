import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Bol ke Order",
    short_name: "Bol ke Order",
    description: "Kirana reorder by voice",
    start_url: "/store",
    display: "standalone",
    lang: "en",
    // The cream page behind the app, and the app icon's orange.
    background_color: "#f6f0ea",
    theme_color: "#d2661e",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      // The same art on a full orange square, inside the safe circle, for launchers that crop.
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
