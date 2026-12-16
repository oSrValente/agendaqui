import "server-only"; // segredos: o build falha se algum arquivo do navegador importar este
import { cifrar, decifrar } from "@/lib/google";
import { supaAdmin } from "@/lib/supabase/admin";

/**
 * Mercado Pago: cada profissional liga a própria conta (OAuth) e as cobranças saem no nome dele.
 * Roda só no servidor do site. Variáveis na Vercel:
 *  - MP_CLIENT_ID e MP_CLIENT_SECRET: da aplicação do AgendAqui em mercadopago.com.br/developers
 *  - SUPABASE_SERVICE_ROLE_KEY: chave do Supabase que deixa o servidor gravar o pagamento
 */
const API = "https://api.mercadopago.com";
export const SITE = "https://agendaqui.me";
export const MP_REDIRECT = SITE + "/api/mp/callback";

export function mpConfig() {
  const id = (process.env.MP_CLIENT_ID || "").trim();
  const segredo = (process.env.MP_CLIENT_SECRET || "").trim();
  const service = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  return id && segredo && service ? { id, segredo } : null;
}

export class ErroMP extends Error {}

/** chamada à API do Mercado Pago com a chave de quem recebe */
export async function mp<T = Record<string, unknown>>(token: string, caminho: string, opts: { method?: string; body?: unknown; idem?: string } = {}): Promise<T> {
  const r = await fetch(API + caminho, {
    method: opts.method || "GET",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(opts.idem ? { "X-Idempotency-Key": opts.idem } : {}) },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    cache: "no-store",
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const causa = Array.isArray(j?.cause) && j.cause[0]?.description ? String(j.cause[0].description) : "";
    console.error("mp", caminho, r.status, j?.message, causa);
    throw new ErroMP(causa || j?.message || `Mercado Pago respondeu ${r.status}.`);
  }
  return j as T;
}

type Token = { access_token: string; refresh_token: string; public_key?: string; user_id: number | string; expires_in?: number };

/** troca o código da volta do Mercado Pago (ou o refresh_token) por chaves novas */
export async function pedirToken(corpo: Record<string, string>): Promise<Token> {
  const cfg = mpConfig();
  if (!cfg) throw new ErroMP("Mercado Pago não configurado.");
  const r = await fetch(API + "/oauth/token", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ client_id: cfg.id, client_secret: cfg.segredo, ...corpo }), cache: "no-store",
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) { console.error("mp/oauth", r.status, j?.message || j?.error); throw new ErroMP("Não foi possível ligar a conta Mercado Pago."); }
  return j as Token;
}

export async function salvarConta(fornecedor: string, t: Token) {
  const cfg = mpConfig()!;
  const adm = supaAdmin();
  const expira = new Date(Date.now() + (Number(t.expires_in) || 15552000) * 1000).toISOString();
  const { error } = await adm.from("mp_contas").upsert({
    fornecedor_id: fornecedor, mp_user_id: String(t.user_id), access_token: cifrar(t.access_token, cfg.segredo),
    refresh_token: cifrar(t.refresh_token, cfg.segredo), public_key: t.public_key || "", expira_em: expira, ligado_em: new Date().toISOString(),
  });
  if (error) throw error;
  const { error: e2 } = await adm.from("fornecedores").update({ recebe_pix: true }).eq("id", fornecedor);
  if (e2) throw e2;
}

/** chave de acesso do profissional (renova sozinha quando falta menos de 15 dias) */
export async function tokenDo(fornecedor: string): Promise<string | null> {
  const cfg = mpConfig();
  if (!cfg) return null;
  const adm = supaAdmin();
  const { data: c } = await adm.from("mp_contas").select("access_token, refresh_token, expira_em").eq("fornecedor_id", fornecedor).maybeSingle();
  if (!c) return null;
  if (new Date(c.expira_em).getTime() - Date.now() > 15 * 86400000) return decifrar(c.access_token, cfg.segredo);
  try {
    const t = await pedirToken({ grant_type: "refresh_token", refresh_token: decifrar(c.refresh_token, cfg.segredo) });
    await salvarConta(fornecedor, t);
    return t.access_token;
  } catch (e) {
    console.error("mp/renovar", fornecedor, e);
    // ainda válida? usa a atual
    return new Date(c.expira_em).getTime() > Date.now() ? decifrar(c.access_token, cfg.segredo) : null;
  }
}

/** taxa do AgendAqui: comissao_pct % do valor total do agendamento, descontada do que o cliente paga agora */
export async function comissaoDe(precoTotal: number, valorAgora: number) {
  const c = Math.round(Number(precoTotal) * (await comissaoPct())) / 100;
  return Math.min(Math.max(0, c), Math.max(0, valorAgora - 0.01));
}

async function configNum(chave: string, padrao: number) {
  const { data } = await supaAdmin().from("config").select("valor").eq("chave", chave).maybeSingle();
  const n = Number(data?.valor);
  return Number.isFinite(n) && n >= 0 && n < 50 ? n : padrao;
}

/**
 * Quanto cobrar do cliente agora. Se o profissional repassa as taxas, o preço da reserva já vem com elas
 * (calculadas pela taxa do cartão quando ele aceita cartão). No Pix, o cliente ganha o desconto da diferença.
 */
export async function cobrancaDe(f: { repassa_taxas?: boolean | null; aceita_cartao?: boolean | null }, precoTotal: number, valor: number, tipo: "pix" | "cartao" = "cartao") {
  const comissao = await comissaoDe(precoTotal, valor);
  if (tipo !== "pix" || !f.repassa_taxas || f.aceita_cartao === false) return { total: valor, comissao };
  const site = await comissaoPct();
  const pix = await configNum("taxa_mp_pix", 0.99), cartao = await configNum("taxa_mp_cartao", 4.98);
  const total = Math.round(valor * ((1 - (site + cartao) / 100) / (1 - (site + pix) / 100)) * 100) / 100;
  return { total: Math.min(valor, Math.max(total, comissao + 0.01)), comissao };
}

export async function comissaoPct() {
  const { data } = await supaAdmin().from("config").select("valor").eq("chave", "comissao_pct").maybeSingle();
  return Math.min(100, Math.max(0, Number(data?.valor) || 0));
}

type Pagamento = { id: number; status: string; external_reference?: string; transaction_amount: number; payment_type_id?: string };

/**
 * Confere no Mercado Pago um pagamento do profissional e, se aprovado, confirma a reserva.
 * Se o horário já foi perdido, devolve o dinheiro. Devolve "paga", "pendente", "devolvida" ou "cancelada".
 */
export async function conferirPagamentoMP(fornecedor: string, pagamento: string): Promise<{ status: string; reserva?: string }> {
  const token = await tokenDo(fornecedor);
  if (!token || !/^\d{1,20}$/.test(pagamento)) return { status: "desconhecida" };
  const p = await mp<Pagamento>(token, `/v1/payments/${pagamento}`);
  const reserva = p.external_reference || "";
  if (!/^[0-9a-f-]{36}$/i.test(reserva)) return { status: "desconhecida" };
  const adm = supaAdmin();
  const { data: r } = await adm.from("reservas").select("id, fornecedor_id, exigido, pago").eq("id", reserva).maybeSingle();
  if (!r || r.fornecedor_id !== fornecedor) return { status: "desconhecida" };

  const id = String(p.id);
  const tipo = p.payment_type_id === "bank_transfer" ? "pix" : "cartao";
  const { data: c } = await adm.from("cobrancas").select("id, status").eq("id", id).maybeSingle();
  if (!c) {
    // cartão: a cobrança só nasce quando o cliente paga no Mercado Pago
    await adm.from("cobrancas").insert({ id, reserva_id: reserva, valor: p.transaction_amount, provedor: "mp", tipo, copia_cola: "" });
  } else if (c.status !== "pendente") return { status: c.status, reserva };

  if (p.status !== "approved") {
    if (["cancelled", "rejected", "refunded", "charged_back"].includes(p.status)) {
      await adm.from("cobrancas").update({ status: "cancelada" }).eq("id", id).eq("status", "pendente");
      return { status: "cancelada", reserva };
    }
    return { status: "pendente", reserva };
  }
  // valor menor que o combinado não confirma (o profissional pode confirmar à mão)
  // (o Pix tem o valor fixado por nós e pode ter desconto; a conferência vale para o cartão)
  if (!c && Number(p.transaction_amount) + 0.009 < Number(r.exigido) - Number(r.pago)) return { status: "pendente", reserva };
  const { data: res, error } = await adm.rpc("pix_pago", { p_cobranca: id });
  if (error) throw error;
  if (res === "devolver") {
    try { await mp(token, `/v1/payments/${id}/refunds`, { method: "POST", body: {}, idem: "devolve-" + id }); }
    catch (e) { console.error("mp: falha ao devolver", id, e); }
    return { status: "devolvida", reserva };
  }
  return { status: "paga", reserva };
}
