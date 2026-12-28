import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Saints · Estética Automotiva",
    short_name: "Saints",
    description: "Orçamentos, agenda por box e retornos para estúdios de estética automotiva.",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    theme_color: "#050507",
    background_color: "#050507",
    lang: "pt-BR",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
