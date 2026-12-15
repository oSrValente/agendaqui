import { addDays, dow, msAte, nowMin, toHM, toMin, today } from "./datas";
import type { Fornecedor, Ocupado, Reserva } from "./tipos";
import { colorOf } from "./formato";
import { EXIGE_PAGAMENTO_ONLINE, PAGAMENTOS_ATIVOS } from "@/config/pagamentos";

/** reserva que ainda segura o horário (confirmada, ou aguardando pagamento dentro do prazo) */
export const vivo = (b: Pick<Reserva, "status" | "expira_em">) =>
  b.status === "ativa" || (b.status === "pendente" && (!b.expira_em || new Date(b.expira_em).getTime() > Date.now()));
/** status mostrado na tela, já considerando o prazo de pagamento vencido */
export const statusReal = (b: Reserva) => (b.status === "pendente" && !vivo(b) ? "expirada" : b.status);
export const isPast = (b: Pick<Reserva, "data" | "hora">) => b.data < today() || (b.data === today() && toMin(b.hora) < nowMin());

export const isOpen = (p: Fornecedor, date: string) => {
  const h = p.horarios[String(dow(date))];
  return !!(h && h.ativo) && !(p.bloqueios || []).includes(date);
};

/** ritmo do serviço mais rápido (sem serviço, vale o intervalo salvo) */
export const passoAuto = (p: Fornecedor) => Math.max(5, p.servicos?.length ? Math.min(...p.servicos.map((s) => s.duracao)) : p.intervalo || 30);
/** os horários saem no ritmo do serviço mais rápido, a não ser que o profissional tenha escolhido outro tempo */
export const passoAgenda = (p: Fornecedor) => (p.intervalo_auto === false ? Math.max(5, p.intervalo || 30) : passoAuto(p));
/** horários livres no intervalo escolhido pelo profissional (padrão 30 min), descontando pausa, reservas e o que já passou */
export function slots(p: Fornecedor, date: string, dur: number, ocupados: Ocupado[], ignoreId?: string | null) {
  if (!isOpen(p, date) || date < today()) return [];
  const h = p.horarios[String(dow(date))];
  const st = toMin(h.inicio), en = toMin(h.fim);
  const pi = h.pausaIni && h.pausaFim ? toMin(h.pausaIni) : null, pf = pi !== null ? toMin(h.pausaFim) : null;
  const busy = ocupados.filter((b) => b.fornecedor_id === p.id && b.data === date && b.reserva_id !== ignoreId).map((b) => [toMin(b.hora), toMin(b.hora) + b.duracao]);
  (p.bloqueios_h || []).filter((b) => b.data === date).forEach((b) => busy.push([toMin(b.de), toMin(b.ate)]));
  const limit = date === today() ? nowMin() : -1;
  const out: string[] = [];
  const passo = passoAgenda(p);
  for (let t = st; t + dur <= en; t += passo) {
    if (t <= limit) continue;
    if (pi !== null && pf !== null && t < pf && t + dur > pi) continue;
    if (busy.some(([s, e]) => t < e && t + dur > s)) continue;
    out.push(toHM(t));
  }
  return out;
}
export const inPeriod = (t: string, per: string) => { const m = toMin(t); return per === "manha" ? m < 720 : per === "tarde" ? m >= 720 && m < 1080 : per === "noite" ? m >= 1080 : true; };
export function nextFree(p: Fornecedor, dur: number, ocupados: Ocupado[], per = "") {
  for (let i = 0; i < 60; i++) { const d = addDays(today(), i); const s = slots(p, d, dur, ocupados).filter((t) => inPeriod(t, per)); if (s.length) return { date: d, times: s }; }
  return null;
}
/** pedido que espera o profissional combinar (preço a combinar, ou tempo a combinar sem pagamento antes) */
export const aCombinar = (b: Pick<Reserva, "a_combinar" | "dur_a_combinar" | "exigido">) => b.a_combinar || (b.dur_a_combinar && !Number(b.exigido));
/** o cliente agenda pelo site? Só com pagamento antes, então o profissional precisa ter ligado o Mercado Pago */
export const aceitaOnline = (p: Pick<Fornecedor, "recebe_pix">) => !PAGAMENTOS_ATIVOS || !EXIGE_PAGAMENTO_ONLINE || p.recebe_pix;
/** Pix simulado ("Já paguei")? Vem da tabela config; com o Pix de verdade, só cobra antes quem tem conta de recebimento. */
let pixSimulado = true;
export const definirPixSimulado = (v: boolean) => { pixSimulado = v; };
export function exigido(p: Fornecedor, preco: number) {
  if (!p.recebe_pix && !pixSimulado) return 0;
  if (p.pag_modo === "integral") return Number(preco);
  // "Confirmar na hora" saiu: quem ainda estiver assim cobra sinal de 50%
  return Math.round(Number(preco) * (p.pag_modo === "parcial" ? p.pag_percentual : 50)) / 100;
}
export const pagTexto = (p: Fornecedor) => !p.recebe_pix && !pixSimulado ? "Confirmação imediata, paga no local" : p.pag_modo === "integral" ? "Confirmação após pagamento integral" : `Confirmação após sinal de ${p.pag_modo === "parcial" ? p.pag_percentual : 50}%`;
export const remTexto = (p: Fornecedor) => p.rem_permite ? `Remarcação pelo app até ${p.rem_horas}h antes do horário` : "Este profissional não permite remarcar pelo app";
export function podeRemarcar(b: Reserva, p: Fornecedor): { ok: boolean; msg?: string } {
  if (!p.rem_permite) return { ok: false, msg: "Este profissional não permite remarcar pelo app. Fale com ele pelo WhatsApp." };
  if (msAte(b.data, b.hora) < p.rem_horas * 3600000) return { ok: false, msg: `O prazo para remarcar acabou (até ${p.rem_horas}h antes).` };
  return { ok: true };
}
/** o que acontece com o valor pago se a reserva for cancelada agora (regra do banco: _marcar_devolucao) */
export function devolveAoCancelar(b: Reserva, p: Fornecedor, quem: "cliente" | "fornecedor"): boolean {
  return quem === "fornecedor" || msAte(b.data, b.hora) >= p.rem_horas * 3600000;
}
export const mapsUrl = (p: Fornecedor) => p.geo_lat != null && p.geo_lng != null
  ? `https://www.google.com/maps/dir/?api=1&destination=${p.geo_lat},${p.geo_lng}`
  : p.maps_link || "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(p.endereco + ", " + p.cidade + " - " + p.uf);
export const coverStyle = (p: Pick<Fornecedor, "id" | "capa">): React.CSSProperties => p.capa
  ? { background: `url("${p.capa}") center/cover` }
  : { background: `linear-gradient(120deg, ${colorOf(p.id)}, color-mix(in srgb, ${colorOf(p.id)} 45%, var(--ink)))` };
export const minDur = (p: Fornecedor) => (p.servicos.length ? Math.min(...p.servicos.map((s) => s.duracao)) : Infinity);
export const servicoMaisCurto = (p: Fornecedor) => p.servicos.slice().sort((a, b) => a.duracao - b.duracao)[0];

/** lê endereço e coordenadas de um link do Google Maps */
export function lerLinkMaps(url: string, cidades: Record<string, string[]> | null) {
  const out: { endereco?: string; geo?: { lat: number; lng: number }; uf?: string; cidade?: string } = {};
  if (!url) return out;
  try {
    const u = new URL(url); const m = u.pathname.match(/\/place\/([^/]+)/); if (m) out.endereco = decodeURIComponent(m[1].replace(/\+/g, " "));
    const c = url.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || url.match(/[?&](?:q|query|destination|ll)=(-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)/i);
    if (c) out.geo = { lat: Number(c[1]), lng: Number(c[2]) };
    const q = u.searchParams.get("q") || u.searchParams.get("query"); if (!out.endereco && q && !/^-?\d+\.\d+,/.test(q)) out.endereco = q;
    if (out.endereco && cidades) {
      const mm = out.endereco.match(/^(.*?),\s*([^,]+?)\s*-\s*([A-Z]{2})(?:,|$)/);
      if (mm && cidades[mm[3]]) { const city = cidades[mm[3]].find((x) => x.toLowerCase() === mm[2].trim().toLowerCase()); if (city) { out.uf = mm[3]; out.cidade = city; out.endereco = mm[1].trim(); } }
    }
  } catch { /* link inválido */ }
  return out;
}
