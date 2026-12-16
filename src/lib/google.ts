import "server-only"; // segredos: o build falha se algum arquivo do navegador importar este
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { MARCA } from "@/config/marca";
import { supaAdmin } from "@/lib/supabase/admin";

/** Ligação com a Google Agenda. Roda só no servidor do site. */
export const ESCOPO_AGENDA = "https://www.googleapis.com/auth/calendar.events";
const FUSO = "America/Sao_Paulo";

export function googleConfig() {
  const id = (process.env.GOOGLE_CLIENT_ID || "").trim();
  const segredo = (process.env.GOOGLE_CLIENT_SECRET || "").trim();
  return id && segredo ? { id, segredo } : null;
}

const chave = (segredo: string) => createHash("sha256").update("agendaqui-google:" + segredo).digest();

export function cifrar(texto: string, segredo: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", chave(segredo), iv);
  const dado = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), dado].map((b) => b.toString("base64url")).join(".");
}
export function decifrar(texto: string, segredo: string) {
  const [iv, tag, dado] = texto.split(".").map((p) => Buffer.from(p, "base64url"));
  const d = createDecipheriv("aes-256-gcm", chave(segredo), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(dado), d.final()]).toString("utf8");
}

/** "state" assinado: liga a volta do Google à pessoa que pediu */
export function assinarEstado(dados: { uid: string; volta: string }, segredo: string) {
  const corpo = Buffer.from(JSON.stringify({ ...dados, t: Date.now() })).toString("base64url");
  const sig = createHmac("sha256", chave(segredo)).update(corpo).digest("base64url");
  return corpo + "." + sig;
}
export function lerEstado(estado: string, segredo: string): { uid: string; volta: string } | null {
  const [corpo, sig] = (estado || "").split(".");
  if (!corpo || !sig) return null;
  const certo = createHmac("sha256", chave(segredo)).update(corpo).digest();
  const veio = Buffer.from(sig, "base64url");
  if (veio.length !== certo.length || !timingSafeEqual(veio, certo)) return null;
  const d = JSON.parse(Buffer.from(corpo, "base64url").toString("utf8"));
  if (Date.now() - d.t > 15 * 60 * 1000) return null;
  return { uid: d.uid, volta: d.volta };
}

export class TokenInvalido extends Error {}

export async function tokenDeAcesso(refresh: string, cfg: { id: string; segredo: string }) {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: cfg.id, client_secret: cfg.segredo, refresh_token: refresh, grant_type: "refresh_token" }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { if (j.error === "invalid_grant") throw new TokenInvalido(); throw new Error("Google: " + (j.error || r.status)); }
  return j.access_token as string;
}

type Pessoa = { perfil_id: string; token: string; papel: "profissional" | "cliente"; evento_id: string | null };
type Dados = { id: string; servico: string; data: string; hora: string; duracao: number; status: string; cliente: string; cliente_tel: string;
  profissional: string; prof_tel: string; local: string; pessoas: Pessoa[] };

function horario(data: string, hora: string, somar = 0) {
  const [a, m, d] = data.split("-").map(Number); const [h, mi] = hora.split(":").map(Number);
  const x = new Date(Date.UTC(a, m - 1, d, h, mi + somar));
  return x.toISOString().slice(0, 19);
}

function evento(r: Dados, papel: Pessoa["papel"]) {
  const prof = papel === "profissional";
  const linhas = prof
    ? [`Cliente: ${r.cliente}`, r.cliente_tel ? `Telefone: ${r.cliente_tel}` : ""]
    : [`Profissional: ${r.profissional}`, r.prof_tel ? `Telefone: ${r.prof_tel}` : ""];
  return {
    summary: `${r.servico} · ${prof ? r.cliente : r.profissional}`,
    description: [...linhas.filter(Boolean), "", `Agendado pelo ${MARCA.nome}: ${MARCA.site}`].join("\n"),
    ...(prof ? {} : { location: r.local }),
    start: { dateTime: horario(r.data, r.hora), timeZone: FUSO },
    end: { dateTime: horario(r.data, r.hora, r.duracao), timeZone: FUSO },
    source: { title: MARCA.nome, url: MARCA.site },
  };
}

const API = "https://www.googleapis.com/calendar/v3/calendars/primary/events";

/** Coloca, atualiza ou tira o agendamento da Google Agenda de quem tiver ligado. */
/** id fixo do evento, igual em todas as agendas: assim dá para apagar mesmo sem ter guardado o id */
const idFixo = (reserva: string) => "aq" + reserva.replace(/-/g, "").toLowerCase();

export async function sincronizarReserva(s: SupabaseClient, reservaId: string) {
  const cfg = googleConfig(); if (!cfg) return;
  // google_dados_reserva (com a sessão da pessoa) só responde se ela for o cliente ou o profissional da reserva
  const { data, error } = await s.rpc("google_dados_reserva", { p_reserva: reservaId });
  if (error || !data) return;
  const r = data as Dados;
  // as chaves (cifradas) do Google não vão mais para quem chama a função; o servidor busca à parte
  if (r.pessoas.some((p) => !p.token)) {
    const { data: tk } = await supaAdmin().rpc("google_tokens", { p_reserva: r.id });
    const mapa = (tk || {}) as Record<string, string>;
    r.pessoas = r.pessoas.map((p) => ({ ...p, token: p.token || mapa[p.perfil_id] || "" })).filter((p) => p.token);
  }
  const vale = r.status === "ativa";
  const fixo = idFixo(r.id);
  for (const p of r.pessoas) {
    try {
      const acesso = await tokenDeAcesso(decifrar(p.token, cfg.segredo), cfg);
      const h = { Authorization: `Bearer ${acesso}`, "Content-Type": "application/json" };
      const apagar = async () => {
        const ids = [...new Set([p.evento_id, fixo].filter(Boolean) as string[])];
        let tudoOk = true;
        for (const id of ids) {
          const d = await fetch(`${API}/${encodeURIComponent(id)}`, { method: "DELETE", headers: h });
          if (!d.ok && d.status !== 404 && d.status !== 410) { tudoOk = false; console.error("google agenda: apagar", d.status, await d.text().catch(() => "")); }
        }
        if (tudoOk && p.evento_id) await s.rpc("google_marcar_evento", { p_reserva: r.id, p_perfil: p.perfil_id, p_evento: null });
      };
      if (!vale) { await apagar(); continue; }

      const corpo = { ...evento(r, p.papel), status: "confirmed" };
      const id = p.evento_id || fixo;
      let ok = false;
      const up = await fetch(`${API}/${encodeURIComponent(id)}`, { method: "PATCH", headers: h, body: JSON.stringify(corpo) });
      if (up.ok) ok = true;
      else if (up.status === 404 || up.status === 410) {
        const novo = await fetch(API, { method: "POST", headers: h, body: JSON.stringify({ ...corpo, id: fixo }) });
        if (novo.ok) ok = true;
        else if (novo.status === 409) ok = (await fetch(`${API}/${fixo}`, { method: "PATCH", headers: h, body: JSON.stringify(corpo) })).ok;
        else console.error("google agenda: criar", novo.status, await novo.text().catch(() => ""));
        if (ok) await s.rpc("google_marcar_evento", { p_reserva: r.id, p_perfil: p.perfil_id, p_evento: fixo });
      } else console.error("google agenda: atualizar", up.status, await up.text().catch(() => ""));

      // se cancelaram enquanto o evento era criado, tira de novo
      if (ok) {
        const { data: d2 } = await s.rpc("google_dados_reserva", { p_reserva: r.id });
        if (d2 && (d2 as Dados).status !== "ativa") { p.evento_id = (d2 as Dados).pessoas.find((x) => x.perfil_id === p.perfil_id)?.evento_id || fixo; await apagar(); }
      }
    } catch (e) {
      if (e instanceof TokenInvalido) await s.rpc("google_token_invalido", { p_perfil: p.perfil_id, p_reserva: r.id });
      else console.error("google agenda", e);
    }
  }
}
