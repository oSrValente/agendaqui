"use client";
import { useEffect, useState } from "react";
import { Avatar } from "./ui";
import { avaliacoesDoFornecedor, type AvaliacaoPublica } from "@/lib/dados";
import { FUSO } from "@/lib/constantes";

const ESTRELA = "M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z";

/** uma estrela; "parte" de 0 a 1 diz quanto dela vem pintado */
function Uma({ parte, size }: { parte: number; size: number }) {
  const id = "e" + Math.round(parte * 100);
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ display: "block" }}>
      <defs><linearGradient id={id}><stop offset={parte} stopColor="var(--estrela)" /><stop offset={parte} stopColor="var(--estrela-vazia)" /></linearGradient></defs>
      <path d={ESTRELA} fill={`url(#${id})`} />
    </svg>
  );
}

export const notaTxt = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** só as cinco estrelas (pinta a fração da média) */
export function Estrelinhas({ nota, size = 16 }: { nota: number; size?: number }) {
  return <span className="estrelas" role="img" aria-label={`${notaTxt(nota)} de 5 estrelas`}>
    {[0, 1, 2, 3, 4].map((i) => <Uma key={i} parte={Math.max(0, Math.min(1, nota - i))} size={size} />)}</span>;
}

/** média e quantidade (ex.: ★★★★☆ 4,6 (12 avaliações)). Sem avaliação: "Novo" ou nada. */
export function Estrelas({ media, qtd, size = 16, curto, semNada }: { media: number | null | undefined; qtd: number | null | undefined; size?: number; curto?: boolean; semNada?: boolean }) {
  const n = Number(qtd) || 0;
  if (!n || media == null) return semNada ? null : <span className="muted" style={{ fontSize: ".85rem" }}>Ainda sem avaliações</span>;
  return (
    <span className="row nota" style={{ gap: 6, flexWrap: "nowrap" }}>
      <Estrelinhas nota={Number(media)} size={size} />
      <b>{notaTxt(Number(media))}</b>
      <span className="muted">({n}{curto ? "" : n === 1 ? " avaliação" : " avaliações"})</span>
    </span>
  );
}

/** escolher de 1 a 5 estrelas tocando nelas */
export function EscolherEstrelas({ valor, onChange, size = 34 }: { valor: number; onChange: (n: number) => void; size?: number }) {
  const [sobre, setSobre] = useState(0);
  const v = sobre || valor;
  const NOMES = ["", "Ruim", "Regular", "Bom", "Muito bom", "Excelente"];
  return (
    <div className="row" style={{ gap: 10 }}>
      <div className="escolher" role="radiogroup" aria-label="Sua nota" onMouseLeave={() => setSobre(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={valor === n} aria-label={`${n} ${n === 1 ? "estrela" : "estrelas"}`}
            onMouseEnter={() => setSobre(n)} onClick={() => onChange(n)}>
            <Uma parte={n <= v ? 1 : 0} size={size} />
          </button>
        ))}
      </div>
      {v > 0 && <span className="muted" style={{ fontSize: ".9rem" }}>{NOMES[v]}</span>}
    </div>
  );
}

/** cartão com a média e as avaliações de um profissional, na página dele */
export function CartaoAvaliacoes({ fornecedorId, media, qtd, mine }: { fornecedorId: string; media: number | null; qtd: number; mine?: boolean }) {
  const [lista, setLista] = useState<AvaliacaoPublica[] | null>(null);
  const [todas, setTodas] = useState(false);
  useEffect(() => { if (qtd > 0) avaliacoesDoFornecedor(fornecedorId).then(setLista); else setLista([]); }, [fornecedorId, qtd]);
  const vis = (lista || []).slice(0, todas ? undefined : 5);
  const dist = [5, 4, 3, 2, 1].map((n) => ({ n, q: (lista || []).filter((a) => a.nota === n).length }));
  return (
    <div className="card stack" id="avaliacoes">
      <h2>Avaliações</h2>
      {!qtd || media == null ? <p className="muted">{mine ? "Você ainda não recebeu avaliações. Depois de cada atendimento, o cliente pode dar de 1 a 5 estrelas na agenda dele." : "Este profissional ainda não recebeu avaliações. Quem é atendido pelo app pode avaliar depois do horário."}</p> : <>
        <div className="avresumo">
          <div style={{ textAlign: "center" }}><div className="avmedia">{notaTxt(Number(media))}</div><Estrelinhas nota={Number(media)} size={18} />
            <div className="muted" style={{ fontSize: ".82rem", marginTop: 2 }}>{qtd} {qtd === 1 ? "avaliação" : "avaliações"}</div></div>
          {lista && lista.length > 0 && <div className="avbarras">{dist.map(({ n, q }) => (
            <div key={n} className="avbarra"><span>{n}</span><i><b style={{ width: `${(q / lista.length) * 100}%` }} /></i><span className="muted">{q}</span></div>))}</div>}
        </div>
        {lista === null ? <p className="muted">Carregando…</p> : <div className="stack" style={{ gap: 0 }}>{vis.map((a) => (
          <div key={a.id} className="avitem">
            <div className="row" style={{ gap: 8, flexWrap: "nowrap" }}><Avatar id={a.id} nome={a.nome} foto={a.foto} size={32} round />
              <div style={{ minWidth: 0, flex: 1 }}><b>{a.nome}</b><div className="row" style={{ gap: 6 }}><Estrelinhas nota={a.nota} size={13} /><span className="muted" style={{ fontSize: ".78rem" }}>{new Date(a.criado_em).toLocaleDateString("pt-BR", { timeZone: FUSO })}{a.servico && ` · ${a.servico}`}</span></div></div></div>
            {a.comentario && <p style={{ marginTop: 6, whiteSpace: "pre-line" }}>{a.comentario}</p>}
          </div>))}</div>}
        {lista && lista.length > 5 && <button className="btn sm" onClick={() => setTodas(!todas)}>{todas ? "Mostrar menos" : `Ver todas (${lista.length})`}</button>}
      </>}
    </div>
  );
}
