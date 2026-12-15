import type { MetadataRoute } from "next";
import { MARCA } from "@/config/marca";
import { linkAgenda } from "@/lib/link";
import { supaServidor } from "@/lib/supabase/server";

export const revalidate = 3600;

/** lista de páginas para o Google: início + a página de cada profissional */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base: MetadataRoute.Sitemap = [
    { url: MARCA.site, changeFrequency: "daily", priority: 1 },
    { url: `${MARCA.site}/instalar`, priority: 0.3 }, { url: `${MARCA.site}/privacidade`, priority: 0.2 }, { url: `${MARCA.site}/termos`, priority: 0.2 },
  ];
  try {
    const s = await supaServidor();
    const { data } = await s.from("fornecedores").select("slug").limit(5000);
    return [...base, ...(data || []).map((f: { slug: string }) => ({ url: linkAgenda(f.slug), changeFrequency: "weekly" as const, priority: 0.8 }))];
  } catch { return base; }
}
