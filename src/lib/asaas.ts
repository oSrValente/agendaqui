import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Pix pelo Asaas. Roda só no servidor do site.
 * Variáveis na Vercel:
 *  - ASAAS_API_KEY: chave da conta Asaas do AgendAqui (a de testes começa com $aact_hmlg_)
 *  - ASAAS_WEBHOOK_TOKEN: senha que você inventa e coloca também no aviso automático (webhook) do Asaas
 *  - SUPABASE_SERVICE_ROLE_KEY: chave do Supabase que deixa o servidor gravar o pagamento
 */
export function asaasConfig() {
  const chave = (process.env.ASAAS_API_KEY || "").trim();
  const service = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!chave || !service) return null;
  const teste = chave.includes("_hmlg_") || process.env.ASAAS_SANDBOX === "1";
  return { chave, teste, base: teste ? "https://api-sandbox.asaas.com/v3" : "https://api.asaas.com/v3" };
}

export class ErroAsaas extends Error {}

export async function asaas<T = Record<string, unknown>>(caminho: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const cfg = asaasConfig();
  if (!cfg) throw new ErroAsaas("O Pix ainda não está ligado no site.");
  const r = await fetch(cfg.base + caminho, {
    method: opts.method || "GET",
    headers: { access_token: cfg.chave, "Content-Type": "application/json", "User-Agent": "AgendAqui" },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    cache: "no-store",
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = Array.isArray(j?.errors) && j.errors[0]?.description ? String(j.errors[0].description) : `Asaas respondeu ${r.status}.`;
    throw new ErroAsaas(msg);
  }
  return j as T;
}

/** cliente do Supabase com poder de servidor (grava o que o navegador não pode) */
export function supaAdmin(): SupabaseClient {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** dia de hoje no Brasil (AAAA-MM-DD) */
export const hojeBR = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

const PAGO = new Set(["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"]);

/**
 * Confere no Asaas se a cobrança foi paga e, se foi, confirma a reserva.
 * Se o horário já foi perdido, devolve o dinheiro ao cliente.
 * Devolve: "paga", "pendente", "devolvida" ou "cancelada".
 */
export async function conferirCobranca(id: string): Promise<{ status: string; reserva?: string }> {
  const adm = supaAdmin();
  const { data: c } = await adm.from("cobrancas").select("id, reserva_id, status").eq("id", id).maybeSingle();
  if (!c) return { status: "desconhecida" };
  if (c.status !== "pendente") return { status: c.status, reserva: c.reserva_id };
  const p = await asaas<{ status: string; externalReference?: string }>(`/payments/${encodeURIComponent(id)}`);
  if (p.externalReference && p.externalReference !== c.reserva_id) return { status: "pendente", reserva: c.reserva_id };
  if (!PAGO.has(p.status)) {
    if (["REFUNDED", "REFUND_REQUESTED", "DELETED"].includes(p.status)) {
      await adm.from("cobrancas").update({ status: "cancelada" }).eq("id", id).eq("status", "pendente");
      return { status: "cancelada", reserva: c.reserva_id };
    }
    return { status: "pendente", reserva: c.reserva_id };
  }
  const { data: res, error } = await adm.rpc("pix_pago", { p_cobranca: id });
  if (error) throw error;
  if (res === "devolver") {
    try { await asaas(`/payments/${encodeURIComponent(id)}/refund`, { method: "POST", body: {} }); }
    catch (e) { console.error("asaas: falha ao devolver", id, e); }
    return { status: "devolvida", reserva: c.reserva_id };
  }
  return { status: "paga", reserva: c.reserva_id };
}

export const soDigitos = (s: string) => (s || "").replace(/\D/g, "");
