"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "./App";
import { avisarGoogle, rpc } from "@/lib/dados";
import { fmtDate, hhmm } from "@/lib/datas";
import { brl, msgErro } from "@/lib/formato";
import { vivo } from "@/lib/regras";
import type { Fornecedor, Reserva } from "@/lib/tipos";

type Cobranca = { id: string; valor: number; cheio?: number; copia_cola: string; qr: string; teste?: boolean };

/**
 * Pagamento do agendamento.
 * - Profissional com Mercado Pago ligado: Pix de verdade (ou cartão na página do Mercado Pago), confirmado sozinho.
 * - Senão (enquanto o Pix simulado estiver ligado): botão "Já paguei".
 */
export function ModalPagar({ r: r0, f, fechar, restam = 0 }: { r: Reserva; f: Fornecedor; fechar: () => void; restam?: number }) {
  const app = useApp();
  /** o cliente pode trocar entre pagar o sinal e o valor todo (muda o valor a pagar do agendamento) */
  const [r, setR] = useState<Reserva>(r0);
  const sinal = f.pag_modo === "integral" ? null : Math.round(Number(r0.preco) * (f.pag_modo === "parcial" ? f.pag_percentual : 50)) / 100;
  const podeEscolher = sinal != null && sinal < Number(r0.preco) && !Number(r0.pago);
  const [trocando, setTrocando] = useState(false);
  const exp = r.expira_em ? new Date(r.expira_em).getTime() : Date.now();
  const [cob, setCob] = useState<Cobranca | null>(null);
  const [simulado, setSimulado] = useState(!f.recebe_pix);
  const [erro, setErro] = useState("");
  const [env, setEnv] = useState(false);
  const acabou = useRef(false);

  const gerar = useCallback(async () => {
    setErro("");
    try {
      const res = await fetch("/api/mp/pix", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reserva: r.id }) });
      const j = await res.json().catch(() => ({}));
      if (j.simulado) { setSimulado(true); return; }
      if (!res.ok || !j.copia_cola) { setErro(j.erro || "Não foi possível gerar o Pix agora. Tente de novo."); return; }
      setCob(j as Cobranca);
    } catch { setErro("Sem conexão. Tente de novo."); }
  }, [r.id]);
  /** forma de pagamento: o cliente escolhe primeiro o valor, depois Pix ou cartão, e só então paga */
  const temCartao = f.aceita_cartao !== false;
  const [meio, setMeio] = useState<"pix" | "cartao" | null>(temCartao ? null : "pix");
  useEffect(() => { if (f.recebe_pix && meio === "pix" && !cob) gerar(); }, [f.recebe_pix, meio, cob, gerar]);

  const confirmado = useCallback(async () => {
    if (acabou.current) return; acabou.current = true;
    avisarGoogle(r.id);
    fechar(); await app.recarregar();
    if (restam) { app.toast(`Pago. Falta${restam > 1 ? "m" : ""} ${restam} para pagar.`); return; }
    app.aviso("Agendamento confirmado", `Pagamento recebido. ${r.servico} em ${fmtDate(r.data)} às ${r.hora} está garantido.`);
  }, [app, fechar, r, restam]);

  const conferir = useCallback(async (avisar: boolean) => {
    if (!cob) return;
    try {
      const j = await (await fetch(`/api/pix/status?c=${encodeURIComponent(cob.id)}`, { cache: "no-store" })).json();
      if (j.status === "paga") { await confirmado(); return; }
      if (j.status === "devolvida") {
        acabou.current = true; fechar(); await app.recarregar();
        app.aviso("Horário não está mais livre", "Seu Pix chegou depois do prazo e o horário já foi ocupado. O valor foi devolvido para a sua conta.");
        return;
      }
      if (avisar) app.toast("Ainda não recebemos o Pix. Assim que cair, o agendamento é confirmado sozinho.");
    } catch { if (avisar) app.toast("Sem conexão. Tente de novo."); }
  }, [cob, confirmado, fechar, app]);

  // pergunta a cada 4 segundos se o Pix já caiu
  useEffect(() => {
    if (!cob) return;
    const iv = setInterval(() => conferir(false), 4000);
    return () => clearInterval(iv);
  }, [cob, conferir]);

  const depois = () => { fechar(); if (vivo(r)) app.toast(`Você tem até ${hhmm(exp)} para pagar${restam ? " cada horário" : ""}. Depois disso o horário é liberado.`); };

  async function pagoSimulado() {
    setEnv(true);
    try { await rpc("informar_pagamento", { p_reserva: r.id }); await confirmado(); }
    catch (e) { fechar(); await app.recarregar(); app.toast(msgErro(e)); }
    finally { setEnv(false); }
  }
  async function cartao() {
    setEnv(true);
    try {
      const res = await fetch("/api/mp/cartao", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reserva: r.id }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok || !j.url) { app.toast(j.erro || "Não foi possível abrir o pagamento com cartão."); setEnv(false); return; }
      window.location.href = j.url;
    } catch { app.toast("Sem conexão. Tente de novo."); setEnv(false); }
  }
  async function escolher(integral: boolean) {
    if (trocando || (integral ? r.exigido >= r.preco : r.exigido < r.preco)) return;
    setTrocando(true); setErro("");
    try {
      const n = await rpc<Reserva>("escolher_pagamento", { p_reserva: r.id, p_integral: integral });
      setR({ ...r, exigido: Number(n.exigido) }); setCob(null);
    } catch (e) { app.toast(msgErro(e)); } finally { setTrocando(false); }
  }
  async function jaPaguei() { setEnv(true); await conferir(true); setEnv(false); }

  const codigo = simulado ? "Pagamento simulado nesta versão" : cob?.copia_cola || "";
  function copiar() {
    const ok = () => app.toast("Código Pix copiado.");
    try { navigator.clipboard.writeText(codigo).then(ok, () => app.toast("Selecione e copie o código.")); } catch { app.toast("Selecione e copie o código."); }
  }
  const valor = meio === "pix" && cob ? cob.valor : r.exigido - r.pago;

  return (
    <div className="overlay" onClick={(e) => { if (e.target === e.currentTarget) depois(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="pTitle">
        <div className="row" style={{ justifyContent: "space-between", flexWrap: "nowrap" }}>
          <div><div className="label">{f.nome}</div><h2 id="pTitle">Pagar para confirmar{restam ? ` (faltam ${restam + 1})` : ""}</h2></div>
          <button className="btn sm" onClick={depois} aria-label="Fechar">✕</button>
        </div>
        <p>{r.servico} · {fmtDate(r.data)}, {r.hora}</p>
        {!simulado && temCartao && <div className="field"><span>Como quer pagar?</span>
          <div className="seg">
            <label className={meio === "pix" ? "on" : ""}><input type="radio" name="pg-meio" checked={meio === "pix"} onChange={() => setMeio("pix")} />Pix{f.repassa_taxas ? " (com desconto)" : ""}</label>
            <label className={meio === "cartao" ? "on" : ""}><input type="radio" name="pg-meio" checked={meio === "cartao"} onChange={() => setMeio("cartao")} />Cartão de crédito</label>
          </div></div>}
        {podeEscolher && <div className="field"><span>Quanto quer pagar agora?</span>
          <div className="seg">
            <label className={r.exigido < r.preco ? "on" : ""}><input type="radio" name="pg-quanto" disabled={trocando} checked={r.exigido < r.preco} onChange={() => escolher(false)} />Sinal · {brl(sinal!)}</label>
            <label className={r.exigido >= r.preco ? "on" : ""}><input type="radio" name="pg-quanto" disabled={trocando} checked={r.exigido >= r.preco} onChange={() => escolher(true)} />Valor total · {brl(r.preco)}</label>
          </div></div>}
        <div className="card" style={{ background: "var(--surface-2)", border: 0, padding: 12 }}>
          <div className="row" style={{ justifyContent: "space-between" }}><span>{r.exigido < r.preco ? "Sinal a pagar agora" : "Valor a pagar agora"}</span><b className="price" style={{ fontSize: "1.2rem" }}>{brl(valor)}</b></div>
          {meio === "pix" && cob?.cheio != null && cob.cheio > cob.valor && <div className="muted" style={{ fontSize: ".85rem" }}>Valor com desconto para pagamento no Pix (de {brl(cob.cheio)} por {brl(cob.valor)}).</div>}
          {r.exigido < r.preco && <div className="muted" style={{ fontSize: ".85rem" }}>Restante de {brl(r.preco - r.exigido)} no local.</div>}
        </div>
        <div className="payinfo"><span>Seu horário fica guardado até <b>{hhmm(exp)}</b>. Se o pagamento não for confirmado até lá, o horário volta a ficar livre para outras pessoas.</span></div>

        {simulado ? <>
          <div className="row"><span className="muted" style={{ fontSize: ".82rem" }}>Pagamento simulado: este profissional ainda não liga o Pix automático. Toque em &quot;Já paguei&quot; para confirmar.</span></div>
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <button className="btn" onClick={depois}>Pagar depois</button>
            <button className="btn primary" onClick={pagoSimulado} disabled={env}>{env ? "Confirmando…" : "Já paguei"}</button>
          </div>
        </> : <>
        {meio === null ? <>
          <p className="muted" style={{ fontSize: ".9rem" }}>Escolha como quer pagar para continuar.</p>
          <div className="row" style={{ justifyContent: "flex-end" }}><button className="btn" onClick={depois}>Pagar depois</button></div>
        </> : meio === "cartao" ? <>
          <p className="muted" style={{ fontSize: ".9rem" }}>Você paga {brl(r.exigido - r.pago)} no cartão, na página segura do Mercado Pago. A confirmação chega sozinha.</p>
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <button className="btn" onClick={depois}>Pagar depois</button>
            <button className="btn primary" onClick={cartao} disabled={env || trocando}>{env ? "Abrindo…" : "Pagar com cartão"}</button>
          </div>
        </> : erro ? <>
          <div className="errbox" role="alert">{erro}</div>
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <button className="btn" onClick={depois}>Pagar depois</button>
            <button className="btn primary" onClick={gerar}>Tentar de novo</button>
          </div>
        </> : !cob ? <p className="muted">Gerando o Pix…</p> : <>
          {cob.qr && <div style={{ textAlign: "center" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`data:image/png;base64,${cob.qr}`} alt="QR Code do Pix" width={200} height={200} style={{ background: "#fff", borderRadius: 8, padding: 6 }} /></div>}
          <div className="field"><span>Pix copia e cola</span><div className="pix">{cob.copia_cola}</div></div>
          <div className="row"><button className="btn" onClick={copiar}>Copiar código</button>
            <span className="muted" style={{ fontSize: ".82rem" }}>Pague no app do seu banco. A confirmação chega sozinha em alguns segundos.</span></div>
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <button className="btn" onClick={depois}>Pagar depois</button>
            <button className="btn primary" onClick={jaPaguei} disabled={env}>{env ? "Conferindo…" : "Já paguei"}</button>
          </div>
        </>}
        </>}
      </div>
    </div>
  );
}
