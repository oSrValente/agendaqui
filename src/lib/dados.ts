"use client";
import { supa } from "./supabase/client";
import type { Avaliacao, AvaliacaoCliente, Fornecedor, Ocupado, Perfil, Reserva } from "./tipos";
import { PAGAMENTOS_ATIVOS } from "@/config/pagamentos";

/** quem não entrou na conta não pode ler telefone, endereço, mapa e Pix (o banco recusa) */
const SEL_PUBLICO = "id, dono_id, slug, nome, categoria, categorias, uf, cidade, descricao, foto, capa, horarios, bloqueios, bloqueios_h, agenda_online, tem_endereco, mostrar_local, mostrar_contato, pag_modo, pag_percentual, recebe_pix, aceita_cartao, repassa_taxas, rem_permite, rem_horas, port_cats, nota_media, nota_qtd, intervalo, intervalo_auto, dur_min, servicos(*), portfolio(*)";
/** logado: + telefone (botão do WhatsApp). Endereço, mapa e Pix vêm só por locais_fornecedores (o banco decide quem vê) */
const SEL_FORN = SEL_PUBLICO.replace(", servicos(*)", ", telefone, criado_em, servicos(*)");
let euId: string | null = null;
/** taxas (config pública) para o preço com taxas repassadas, iguais à função fator_cliente do banco */
let taxas: Record<string, number> | null = null;
async function sel() {
  const { data } = await supa().auth.getSession(); euId = data.session?.user.id ?? null;
  if (!taxas) {
    const { data: c } = await supa().from("config").select("chave, valor").in("chave", ["comissao_pct", "taxa_mp_pix", "taxa_mp_cartao"]);
    taxas = Object.fromEntries((c || []).map((x: { chave: string; valor: unknown }) => [x.chave, Number(x.valor) || 0]));
  }
  return data.session ? SEL_FORN : SEL_PUBLICO;
}
export function fatorCliente(f: { repassa_taxas?: boolean | null; recebe_pix?: boolean | null; aceita_cartao?: boolean | null }, t: Record<string, number> | null) {
  if (!f.repassa_taxas || !f.recebe_pix || !t) return 1;
  return 1 / (1 - ((t.comissao_pct || 0) + ((f.aceita_cartao !== false ? t.taxa_mp_cartao : t.taxa_mp_pix) || 0)) / 100);
}

type Local = { id: string; endereco: string | null; maps_link: string | null; geo_lat: number | null; geo_lng: number | null; pix: string | null };
/**
 * Endereço, mapa e Pix: o banco só entrega ao próprio profissional, a quem tem agendamento com ele
 * ou (endereço e mapa) quando ele deixa o local visível. Quem não entrou não recebe nada.
 */
async function completarLocais(lista: Fornecedor[]) {
  if (!euId || !lista.length) return lista;
  const ids = lista.map((f) => f.id);
  let locais: Local[] | null = null;
  const { data, error } = await supa().rpc("locais_fornecedores", { p_ids: ids });
  if (!error) locais = data as Local[];
  else {
    // banco ainda sem a função nova (antes da atualização): lê direto, como era antes
    const r = await supa().from("fornecedores").select("id, endereco, maps_link, geo_lat, geo_lng, pix").in("id", ids);
    locais = (r.data as Local[] | null) || [];
  }
  const mapa = new Map((locais || []).map((l) => [l.id, l]));
  return lista.map((f) => {
    const l = mapa.get(f.id);
    return l ? { ...f, endereco: l.endereco || "", maps_link: l.maps_link || "", geo_lat: l.geo_lat, geo_lng: l.geo_lng, pix: l.pix || "" } : f;
  });
}

function arrumar(f: Fornecedor): Fornecedor {
  // profissional que repassa as taxas: para o cliente, o preço já vem com elas (o dono vê o preço dele)
  const k = f.dono_id !== euId ? fatorCliente(f, taxas) : 1;
  f.servicos = (f.servicos || []).map((s) => ({ ...s, preco: k > 1 ? Math.round(Number(s.preco) * k * 100) / 100 : Number(s.preco) })).sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome));
  f.portfolio = (f.portfolio || []).sort((a, b) => a.ordem - b.ordem);
  f.bloqueios = f.bloqueios || [];
  f.bloqueios_h = f.bloqueios_h || [];
  f.agenda_online = f.agenda_online !== false;
  f.recebe_pix = !!f.recebe_pix;
  f.tem_endereco = f.tem_endereco ?? !!f.endereco;
  f.mostrar_local = f.mostrar_local !== false; f.mostrar_contato = f.mostrar_contato !== false;
  f.port_cats = f.port_cats || [];
  f.categorias = f.categorias?.length ? f.categorias : [f.categoria];
  f.telefone = f.telefone || ""; f.endereco = f.endereco || ""; f.maps_link = f.maps_link || ""; f.pix = f.pix || "";
  if (!PAGAMENTOS_ATIVOS) f.pag_modo = "nenhum"; // pagamentos pausados: regra guardada no banco, mas não vale
  f.nota_media = f.nota_media == null ? null : Number(f.nota_media); f.nota_qtd = Number(f.nota_qtd) || 0;
  f.geo_lat = f.geo_lat ?? null; f.geo_lng = f.geo_lng ?? null;
  return f;
}
const arrumarReserva = (r: Reserva): Reserva => ({ ...r, itens: r.itens || [], preco: Number(r.preco), exigido: Number(r.exigido), pago: Number(r.pago) });

export async function buscarFornecedores(filtro: { uf?: string; cidade?: string; cat?: string }) {
  let q = supa().from("fornecedores").select(await sel()).order("nome").limit(200);
  if (filtro.uf) q = q.eq("uf", filtro.uf);
  if (filtro.cidade) q = q.eq("cidade", filtro.cidade);
  if (filtro.cat) q = q.contains("categorias", [filtro.cat]);
  const { data, error } = await q;
  if (error) throw error;
  return (await completarLocais(data as unknown as Fornecedor[])).map(arrumar);
}
export async function fornecedorPorSlug(slug: string) {
  const { data, error } = await supa().from("fornecedores").select(await sel()).eq("slug", slug).maybeSingle();
  if (error) throw error;
  return data ? arrumar((await completarLocais([data as unknown as Fornecedor]))[0]) : null;
}
export async function fornecedorPorId(id: string) {
  const { data, error } = await supa().from("fornecedores").select(await sel()).eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? arrumar((await completarLocais([data as unknown as Fornecedor]))[0]) : null;
}
export async function fornecedoresPorIds(ids: string[]) {
  if (!ids.length) return [];
  const { data, error } = await supa().from("fornecedores").select(await sel()).in("id", ids);
  if (error) throw error;
  return (await completarLocais(data as unknown as Fornecedor[])).map(arrumar);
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
  const notas = await notasClientes(u);
  return Object.fromEntries((data as Perfil[]).map((p) => [p.id, { ...p, nota_cliente: notas[p.id] || null }])) as Record<string, Perfil>;
}
export async function rpc<T = Reserva>(nome: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supa().rpc(nome, args);
  if (error) throw error;
  if (MUDA_RESERVA.has(nome)) {
    const id = (data as { id?: string } | null)?.id || (args.p_reserva as string | undefined);
    if (id) avisarGoogle(id);
  }
  // reserva paga cancelada que o banco marcou para devolver: devolve pelo Mercado Pago na hora
  const r = data as { id?: string; devolver?: boolean; pago?: number } | null;
  if (nome === "cancelar_reserva" && r?.id && r.devolver && Number(r.pago) > 0) {
    await fetch("/api/mp/devolver", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reserva: r.id }), keepalive: true }).catch(() => {});
  }
  return data as T;
}

/** funções que mudam um agendamento: depois delas, atualiza a Google Agenda de quem ligou */
const MUDA_RESERVA = new Set(["criar_reserva", "remarcar_reserva", "cancelar_reserva", "confirmar_pagamento", "informar_pagamento"]);
export function avisarGoogle(reserva: string) {
  fetch("/api/google/sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reserva }), keepalive: true }).catch(() => {});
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

/** quantos profissionais e clientes estão cadastrados (para o convite da busca) */
export type Numeros = { profissionais: number; clientes: number; agendamentos: number | null };
export async function numerosComunidade(): Promise<Numeros | null> {
  const { data, error } = await supa().rpc("numeros_comunidade");
  if (error || !data) return null;
  return { profissionais: Number(data.profissionais) || 0, clientes: Number(data.clientes) || 0, agendamentos: data.agendamentos == null ? null : Number(data.agendamentos) || 0 };
}

/** avaliações que a pessoa já deu, por agendamento */
export async function minhasAvaliacoes(uid: string): Promise<Record<string, Avaliacao>> {
  const { data, error } = await supa().from("avaliacoes").select("*").eq("cliente_id", uid);
  if (error) return {};
  return Object.fromEntries((data as Avaliacao[]).map((a) => [a.reserva_id, a]));
}
/** avaliações públicas de um profissional (primeiro nome e foto de quem avaliou) */
export type AvaliacaoPublica = { id: string; nota: number; comentario: string; criado_em: string; servico: string; nome: string; foto: string };
export async function avaliacoesDoFornecedor(fid: string): Promise<AvaliacaoPublica[]> {
  const { data, error } = await supa().rpc("avaliacoes_do_fornecedor", { p_fornecedor: fid, p_limite: 200 });
  if (error) return [];
  return data as AvaliacaoPublica[];
}

/** nota de cada cliente como cliente (média e total, sem dizer quem avaliou) */
export async function notasClientes(ids: string[]): Promise<Record<string, { media: number; qtd: number }>> {
  const u = [...new Set(ids.filter(Boolean))];
  if (!u.length) return {};
  const { data, error } = await supa().rpc("notas_clientes", { p_clientes: u });
  if (error || !data) return {};
  return Object.fromEntries((data as { cliente_id: string; media: number; qtd: number }[]).map((x) => [x.cliente_id, { media: Number(x.media), qtd: Number(x.qtd) }]));
}
/** notas que o profissional já deu aos clientes, por agendamento */
export async function notasDadas(fid: string): Promise<Record<string, AvaliacaoCliente>> {
  const { data, error } = await supa().from("avaliacoes_clientes").select("*").eq("fornecedor_id", fid);
  if (error) return {};
  return Object.fromEntries((data as AvaliacaoCliente[]).map((a) => [a.reserva_id, a]));
}
