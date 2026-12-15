import { cache } from "react";
import { supaServidor } from "@/lib/supabase/server";
import type { Horarios } from "@/lib/tipos";

/** dados públicos do profissional lidos no servidor (para o Google, a prévia do link e a imagem dos stories) */
export type FornPublico = {
  id: string; slug: string; nome: string; categoria: string; categorias: string[] | null; uf: string; cidade: string;
  descricao: string; foto: string; capa: string; horarios: Horarios; nota_media?: number | null; nota_qtd?: number;
  servicos: { nome: string; descricao: string | null; preco: number; a_combinar: boolean; duracao: number }[];
};

/** `erro` = não deu para ler o banco (aí não dizemos que a página não existe) */
export const fornecedorPublico = cache(async (slug: string): Promise<{ f: FornPublico | null; erro: boolean }> => {
  try {
    const s = await supaServidor();
    const { data, error } = await s.from("fornecedores")
      .select("id, slug, nome, categoria, categorias, uf, cidade, descricao, foto, capa, horarios, nota_media, nota_qtd, fator_cliente, servicos(nome, descricao, preco, a_combinar, duracao, ordem)")
      .eq("slug", slug).maybeSingle();
    if (error) return { f: null, erro: true };
    if (!data) return { f: null, erro: false };
    const bruto = data as unknown as Omit<FornPublico, "servicos"> & { servicos: (FornPublico["servicos"][number] & { ordem: number })[] | null };
    // profissional que repassa as taxas: o preço mostrado já vem com elas
    const k = Number((bruto as { fator_cliente?: number }).fator_cliente) || 1;
    const servicos = (bruto.servicos || []).sort((a, b) => a.ordem - b.ordem).map(({ ordem: _o, ...x }) => ({ ...x, preco: k > 1 ? Math.round(Number(x.preco) * k * 100) / 100 : Number(x.preco) }));
    const { fator_cliente: _k, ...resto } = bruto as typeof bruto & { fator_cliente?: number };
    return { f: { ...resto, servicos }, erro: false };
  } catch { return { f: null, erro: true }; }
});

export const categoriasTxt = (f: FornPublico) => (f.categorias?.length ? f.categorias : [f.categoria]).filter(Boolean).join(", ");
