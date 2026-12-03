import type { MetadataRoute } from "next";
import { createClient } from "@supabase/supabase-js";
import { MARCA } from "@/config/marca";

// Mapa do site para o Google: páginas fixas + a página pública de cada profissional.
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const fixas: MetadataRoute.Sitemap = [
    { url: MARCA.site, changeFrequency: "daily", priority: 1 },
    { url: `${MARCA.site}/privacidade`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${MARCA.site}/termos`, changeFrequency: "yearly", priority: 0.2 },
  ];
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL, chave = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !chave) return fixas;
    const { data } = await createClient(url, chave).from("fornecedores").select("slug").limit(5000);
    const perfis = (data || []).map((f: { slug: string }) => ({
      url: `${MARCA.site}/f/${encodeURIComponent(f.slug)}`, changeFrequency: "weekly" as const, priority: 0.8,
    }));
    return [...fixas, ...perfis];
  } catch {
    return fixas;
  }
}
