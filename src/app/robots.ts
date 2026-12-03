import type { MetadataRoute } from "next";
import { MARCA } from "@/config/marca";

// Diz ao Google o que pode aparecer na busca e onde está o mapa do site.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/auth/", "/painel", "/agenda", "/perfil", "/nova-senha"] }],
    sitemap: `${MARCA.site}/sitemap.xml`,
  };
}
