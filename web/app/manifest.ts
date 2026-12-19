import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Super App",
    short_name: "Super App",
    description: "Track daily money and see how much is safe to spend today.",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#F6F3FB",
    theme_color: "#E4F8F6",
    lang: "en",
    orientation: "portrait",
    shortcuts: [{ name: "Add transaction", url: "/?add=1", icons: [{ src: "/icon-192.png", sizes: "192x192" }] }],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
    ],
  };
}
