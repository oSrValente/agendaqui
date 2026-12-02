import type { Metadata } from "next";
import { Suspense } from "react";
import { Carregando } from "@/components/ui";
import { supaServidor } from "@/lib/supabase/server";
import { PaginaFornecedor } from "./PaginaFornecedor";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  try {
    const s = await supaServidor();
    const { data } = await s.from("fornecedores").select("nome, descricao, cidade, uf, foto").eq("slug", slug).maybeSingle();
    if (data) return { title: data.nome, description: `${data.descricao} ${data.cidade}/${data.uf}`.trim(), openGraph: data.foto ? { images: [data.foto] } : undefined };
  } catch { /* sem banco no build */ }
  return { title: "Profissional" };
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <Suspense fallback={<Carregando />}><PaginaFornecedor slug={slug} /></Suspense>;
}
