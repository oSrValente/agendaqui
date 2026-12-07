import type { MetadataRoute } from "next";
import { MARCA } from "@/config/marca";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/painel", "/agenda", "/perfil", "/entrar", "/nova-senha", "/api/", "/auth/"] },
    sitemap: `${MARCA.site}/sitemap.xml`,
  };
}
