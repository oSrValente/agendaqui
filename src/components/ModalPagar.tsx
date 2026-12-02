"use client";
import { useState } from "react";
import { useApp } from "./App";
import { rpc } from "@/lib/dados";
import { fmtDate, hhmm } from "@/lib/datas";
import { brl, msgErro } from "@/lib/formato";
import { vivo } from "@/lib/regras";
import type { Fornecedor, Reserva } from "@/lib/tipos";

/**
 * Etapa 1: Pix simulado (o cliente toca em "Já paguei").
 * Etapa 2: gerar a cobrança Pix de verdade e confirmar pelo aviso automático do banco.
 */
export function ModalPagar({ r, f, fechar, restam = 0 }: { r: Reserva; f: Fornecedor; fechar: () => void; restam?: number }) {
  const app = useApp();
  const [env, setEnv] = useState(false);
  const exp = r.expira_em ? new Date(r.expira_em).getTime() : Date.now();
  const code = "00020126580014BR.GOV.BCB.PIX0136" + (f.pix || "pix").replace(/\W/g, "").slice(0, 20) + "5204000053039865406" + r.exigido.toFixed(2) + "5802BR5925" + "AGENDAMENTO".slice(0, 25) + "6009FORTALEZA62070503***6304" + r.id.slice(-4).toUpperCase();

  const depois = () => { fechar(); if (vivo(r)) app.toast(`Você tem até ${hhmm(exp)} para pagar${restam ? " cada horário" : ""}. Depois disso o horário é liberado.`); };
  async function pago() {
    setEnv(true);
    try {
      await rpc("informar_pagamento", { p_reserva: r.id });
      fechar(); await app.recarregar();
      if (restam) { app.toast(`Pago. Falta${restam > 1 ? "m" : ""} ${restam} para pagar.`); return; }
      app.aviso("Agendamento confirmado", `Pagamento recebido. ${r.servico} em ${fmtDate(r.data)} às ${r.hora} está garantido.`);
    } catch (e) { fechar(); await app.recarregar(); app.toast(msgErro(e)); }
    finally { setEnv(false); }
  }
  function copiar() {
    const ok = () => app.toast("Código Pix copiado.");
    try { navigator.clipboard.writeText(code).then(ok, () => app.toast("Selecione e copie o código.")); } catch { app.toast("Selecione e copie o código."); }
  }
  return (
    <div className="overlay" onClick={(e) => { if (e.target === e.currentTarget) depois(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="pTitle">
        <div className="row" style={{ justifyContent: "space-between", flexWrap: "nowrap" }}>
          <div><div className="label">{f.nome}</div><h2 id="pTitle">Pagar para confirmar{restam ? ` (faltam ${restam + 1})` : ""}</h2></div>
          <button className="btn sm" onClick={depois} aria-label="Fechar">✕</button>
        </div>
        <p>{r.servico} · {fmtDate(r.data)}, {r.hora}</p>
        <div className="card" style={{ background: "var(--surface-2)", border: 0, padding: 12 }}>
          <div className="row" style={{ justifyContent: "space-between" }}><span>{r.exigido < r.preco ? "Sinal a pagar agora" : "Valor a pagar agora"}</span><b className="price" style={{ fontSize: "1.2rem" }}>{brl(r.exigido)}</b></div>
          {r.exigido < r.preco && <div className="muted" style={{ fontSize: ".85rem" }}>Restante de {brl(r.preco - r.exigido)} no local.</div>}
        </div>
        <div className="payinfo"><span>Seu horário fica guardado até <b>{hhmm(exp)}</b>. Se o pagamento não for confirmado até lá, o horário volta a ficar livre para outras pessoas.</span></div>
        <div className="field"><span>Pix copia e cola</span><div className="pix">{code}</div></div>
        <div className="row"><button className="btn" onClick={copiar}>Copiar código</button><span className="muted" style={{ fontSize: ".82rem" }}>Pagamento simulado nesta versão. O Pix de verdade entra na próxima etapa.</span></div>
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <button className="btn" onClick={depois}>Pagar depois</button>
          <button className="btn primary" onClick={pago} disabled={env}>{env ? "Confirmando…" : "Já paguei"}</button>
        </div>
      </div>
    </div>
  );
}
