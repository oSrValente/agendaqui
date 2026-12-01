"use client";
import { supa } from "./supabase/client";
import type { Fornecedor, Ocupado, Perfil, Reserva } from "./tipos";

const SEL_FORN = "*, servicos(*), portfolio(*)";

function arrumar(f: Fornecedor): Fornecedor {
  f.servicos = (f.servicos || []).map((s) => ({ ...s, preco: Number(s.preco) })).sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome));
  f.portfolio = (f.portfolio || []).sort((a, b) => a.ordem - b.ordem);
  f.bloqueios = f.bloqueios || [];
  f.port_cats = f.port_cats || [];
  return f;
}
const arrumarReserva = (r: Reserva): Reserva => ({ ...r, preco: Number(r.preco), exigido: Number(r.exigido), pago: Number(r.pago) });

export async function buscarFornecedores(filtro: { uf?: string; cidade?: string; cat?: string }) {
  let q = supa().from("fornecedores").select(SEL_FORN).order("nome").limit(200);
  if (filtro.uf) q = q.eq("uf", filtro.uf);
  if (filtro.cidade) q = q.eq("cidade", filtro.cidade);
  if (filtro.cat) q = q.eq("categoria", filtro.cat);
  const { data, error } = await q;
  if (error) throw error;
  return (data as Fornecedor[]).map(arrumar);
}
export async function fornecedorPorSlug(slug: string) {
  const { data, error } = await supa().from("fornecedores").select(SEL_FORN).eq("slug", slug).maybeSingle();
  if (error) throw error;
  return data ? arrumar(data as Fornecedor) : null;
}
export async function fornecedorPorId(id: string) {
  const { data, error } = await supa().from("fornecedores").select(SEL_FORN).eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? arrumar(data as Fornecedor) : null;
}
export async function fornecedoresPorIds(ids: string[]) {
  if (!ids.length) return [];
  const { data, error } = await supa().from("fornecedores").select(SEL_FORN).in("id", ids);
  if (error) throw error;
  return (data as Fornecedor[]).map(arrumar);
}
export async function ocupados(ids: string[], de: string, ate: string): Promise<Ocupado[]> {
  if (!ids.length) return [];
  const { data, error } = await supa().rpc("ocupados", { p_fornecedores: ids, p_de: de, p_ate: ate });
  if (error) throw error;
  return data as Ocupado[];
}
export async function reservasDoCliente(uid: string) {
  const { data, error } = await supa().from("reservas").select("*").eq("cliente_id", uid).order("data").order("hora");
  if (error) throw error;
  return (data as Reserva[]).map(arrumarReserva);
}
export async function reservasDoFornecedor(fid: string) {
  const { data, error } = await supa().from("reservas").select("*").eq("fornecedor_id", fid).order("data").order("hora");
  if (error) throw error;
  return (data as Reserva[]).map(arrumarReserva);
}
export async function perfisPorIds(ids: string[]) {
  const u = [...new Set(ids.filter(Boolean))];
  if (!u.length) return {} as Record<string, Perfil>;
  const { data, error } = await supa().from("perfis").select("*").in("id", u);
  if (error) throw error;
  return Object.fromEntries((data as Perfil[]).map((p) => [p.id, p])) as Record<string, Perfil>;
}
export async function rpc<T = Reserva>(nome: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supa().rpc(nome, args);
  if (error) throw error;
  return data as T;
}

/** reduz a imagem no aparelho e envia para o Storage. Devolve o endereço público. */
export async function subirFoto(file: File, max: number, uid: string): Promise<string> {
  const blob = await reduzir(file, max);
  const nome = `${uid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const { error } = await supa().storage.from("fotos").upload(nome, blob, { contentType: "image/jpeg", upsert: false });
  if (error) throw error;
  return supa().storage.from("fotos").getPublicUrl(nome).data.publicUrl;
}
/** apaga do Storage uma foto que foi enviada por este app */
export async function apagarFoto(url: string) {
  const m = url.match(/\/storage\/v1\/object\/public\/fotos\/(.+)$/);
  if (m) await supa().storage.from("fotos").remove([decodeURIComponent(m[1])]);
}
function reduzir(file: File, max: number): Promise<Blob> {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onerror = () => { URL.revokeObjectURL(url); rej(new Error("imagem")); };
    im.onload = () => {
      const k = Math.min(1, max / Math.max(im.width, im.height));
      const c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
      c.getContext("2d")!.drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? res(b) : rej(new Error("imagem"))), "image/jpeg", 0.82);
    };
    im.src = url;
  });
}
