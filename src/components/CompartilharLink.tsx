"use client";
import { useState } from "react";
import { useApp } from "./App";
import { Ico } from "./ui";
import { WALOGO } from "./icones";
import { linkAgenda, msgLinkAgenda } from "@/lib/link";
import type { Fornecedor } from "@/lib/tipos";

/** cartão do profissional com o link da agenda: copiar, mandar no WhatsApp ou compartilhar */
export function CompartilharLink({ p, compacto }: { p: Fornecedor; compacto?: boolean }) {
  const app = useApp();
  const link = linkAgenda(p.slug);
  const msg = msgLinkAgenda(p.nome, p.slug);
  const podeCompartilhar = typeof navigator !== "undefined" && !!navigator.share;

  const [insta, setInsta] = useState(false); const [baixando, setBaixando] = useState(false);
  /** imagem pronta para os stories: no celular abre o compartilhar (Instagram aparece na lista); no computador baixa o arquivo */
  async function stories() {
    setBaixando(true);
    try {
      const blob = await (await fetch(`/api/stories/${p.slug}`)).blob();
      const arq = new File([blob], `agenda-${p.slug}.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [arq] })) { try { await navigator.share({ files: [arq] }); } catch { /* cancelou */ } }
      else { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = arq.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
    } catch { app.toast("Não deu para gerar a imagem. Tente de novo."); }
    finally { setBaixando(false); }
  }
  async function copiar() {
    try { await navigator.clipboard.writeText(link); app.toast("Link copiado. Cole no WhatsApp, Instagram ou onde quiser."); }
    catch { app.toast("Selecione o link e copie."); }
  }
  async function compartilhar() {
    try { await navigator.share({ title: p.nome, text: msg.replace(" " + link, ""), url: link }); } catch { /* cancelou */ }
  }

  return (
    <div className="card stack linkagenda" style={{ gap: 10 }}>
      <div><h3>Seu link de agendamento</h3>
        {!compacto && <p className="muted" style={{ fontSize: ".88rem", marginTop: 4 }}>Mande para seus clientes ou coloque na bio do Instagram. Quem abrir vê seus serviços, preços e horários livres e agenda sozinho.</p>}</div>
      <div className="linkbox"><input readOnly value={link} aria-label="Link da sua agenda" onFocus={(e) => e.target.select()} /></div>
      <div className="row" style={{ gap: 8 }}>
        <button className="btn sm primary" onClick={copiar}>Copiar link</button>
        <a className="btn sm wa" href={"https://wa.me/?text=" + encodeURIComponent(msg)} target="_blank" rel="noopener"><Ico svg={WALOGO} />Enviar no WhatsApp</a>
        {podeCompartilhar && <button className="btn sm" onClick={compartilhar}>Compartilhar…</button>}
        <button className="btn sm" aria-expanded={insta} onClick={() => setInsta(!insta)}>Instagram</button>
      </div>
      {insta && <div className="stack" style={{ gap: 8, fontSize: ".88rem" }}>
        <p><b>Na bio:</b> copie o link acima, abra o Instagram, toque em <b>Editar perfil → Links → Adicionar link externo</b>, cole e dê o título <b>Agende aqui</b>.</p>
        <p><b>Nos stories:</b> baixe a imagem pronta, poste e adicione a figurinha <b>Link</b> com o seu link. Quem tocar cai direto na sua agenda.</p>
        <div className="row"><button className="btn sm primary" onClick={stories} disabled={baixando}>{baixando ? "Gerando…" : "Imagem para os stories"}</button>
          <a className="btn sm" href={`/api/stories/${p.slug}`} target="_blank" rel="noopener">Ver imagem</a></div>
      </div>}
    </div>
  );
}
