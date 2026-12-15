import type { MetadataRoute } from "next";

// PWA manifest. Icons are rendered from assets/brand/niwarift-logo.webp by scripts/make-icons.ts.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Niwarift",
    short_name: "Niwarift",
    description: "Riftbound card prices, decks and trades",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#fbfaf7",
    theme_color: "#fbfaf7",
    categories: ["finance", "games", "utilities"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Cards", url: "/cards" },
      { name: "Decks", url: "/decks" },
      { name: "Trade", url: "/trade" },
    ],
  };
}
