import type { MetadataRoute } from "next";
import { MARCA } from "@/config/marca";

/** dados do "app" para o celular instalar o atalho na tela inicial */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: MARCA.nome,
    short_name: MARCA.nome,
    description: MARCA.descricao,
    lang: "pt-BR",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#FFFFFF",
    theme_color: "#1F5FD1",
    icons: [
      { src: "/icone-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icone-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icone-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
