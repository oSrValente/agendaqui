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
      .select("id, slug, nome, categoria, categorias, uf, cidade, descricao, foto, capa, horarios, nota_media, nota_qtd, repassa_taxas, recebe_pix, aceita_cartao, servicos(nome, descricao, preco, a_combinar, duracao, ordem)")
      .eq("slug", slug).maybeSingle();
    if (error) return { f: null, erro: true };
    if (!data) return { f: null, erro: false };
    const bruto = data as unknown as Omit<FornPublico, "servicos"> & { servicos: (FornPublico["servicos"][number] & { ordem: number })[] | null };
    // profissional que repassa as taxas: o preço mostrado já vem com elas
    const { data: c } = await s.from("config").select("chave, valor").in("chave", ["comissao_pct", "taxa_mp_pix", "taxa_mp_cartao"]);
    const t = Object.fromEntries((c || []).map((x: { chave: string; valor: unknown }) => [x.chave, Number(x.valor) || 0]));
    const b = bruto as { repassa_taxas?: boolean; recebe_pix?: boolean; aceita_cartao?: boolean };
    const k = !b.repassa_taxas || !b.recebe_pix ? 1 : 1 / (1 - ((t.comissao_pct || 0) + ((b.aceita_cartao !== false ? t.taxa_mp_cartao : t.taxa_mp_pix) || 0)) / 100);
    const servicos = (bruto.servicos || []).sort((a, b) => a.ordem - b.ordem).map(({ ordem: _o, ...x }) => ({ ...x, preco: k > 1 ? Math.round(Number(x.preco) * k * 100) / 100 : Number(x.preco) }));
    const { repassa_taxas: _a, recebe_pix: _b, aceita_cartao: _c, ...resto } = bruto as typeof bruto & { repassa_taxas?: boolean; recebe_pix?: boolean; aceita_cartao?: boolean };
    return { f: { ...resto, servicos }, erro: false };
  } catch { return { f: null, erro: true }; }
});

export const categoriasTxt = (f: FornPublico) => (f.categorias?.length ? f.categorias : [f.categoria]).filter(Boolean).join(", ");
