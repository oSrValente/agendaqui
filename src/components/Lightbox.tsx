"use client";
import type { Fornecedor } from "@/lib/tipos";

export function Lightbox({ f, fotos, i, setI, fechar }: { f: Fornecedor; fotos: { url: string; categoria: string }[]; i: number; setI: (i: number) => void; fechar: () => void }) {
  const k = Math.max(0, Math.min(i, fotos.length - 1)); const cur = fotos[k];
  if (!cur) return null;
  const cat = cur.categoria || "Sem categoria";
  return (
    <div className="overlay" onClick={(e) => { if (e.target === e.currentTarget) fechar(); }}>
      <div className="modal lb" role="dialog" aria-modal="true" aria-label={`Portfólio de ${f.nome}`}>
        <div className="row" style={{ justifyContent: "space-between", flexWrap: "nowrap" }}>
          <span className="label">{cat} · {k + 1} de {fotos.length}</span>
          <button className="btn sm" onClick={fechar} aria-label="Fechar">✕</button>
        </div>
        <img src={cur.url} alt={`${cat}, foto ${k + 1}`} />
        <div className="row" style={{ justifyContent: "space-between" }}>
          <button className="btn sm" disabled={k < 1} onClick={() => setI(k - 1)}>‹ Anterior</button>
          <button className="btn sm" disabled={k >= fotos.length - 1} onClick={() => setI(k + 1)}>Próxima ›</button>
        </div>
      </div>
    </div>
  );
}
