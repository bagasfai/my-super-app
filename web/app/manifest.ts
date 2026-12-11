import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Super App",
    short_name: "Super App",
    description: "Catat uang harian dan lihat berapa yang aman dipakai hari ini.",
    start_url: "/",
    display: "standalone",
    background_color: "#F6F3FB",
    theme_color: "#E4F8F6",
    lang: "id",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icon-maskable.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" },
    ],
  };
}
