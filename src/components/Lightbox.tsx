"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Fornecedor } from "@/lib/tipos";

const SEM = "Sem categoria";
type F = { url: string; categoria: string };

/** Visualizador de fotos do portfólio: tela escura, foto grande, troca de categoria sem fechar e faixa de miniaturas que rola sozinha. */
export function Lightbox({ f, fotos, i, fechar }: { f: Fornecedor; fotos: F[]; i: number; setI?: (i: number) => void; fechar: () => void }) {
  const todas: F[] = useMemo(() => {
    const l = (f.portfolio || []).map((x) => ({ url: x.url, categoria: x.categoria || SEM }));
    return l.length ? l : fotos.map((x) => ({ url: x.url, categoria: x.categoria || SEM }));
  }, [f.portfolio, fotos]);
  const cats = useMemo(() => {
    const u = new Set(todas.map((x) => x.categoria));
    return [...(f.port_cats || []).filter((c) => u.has(c)), ...[...u].filter((c) => c !== SEM && !(f.port_cats || []).includes(c)), ...(u.has(SEM) ? [SEM] : [])];
  }, [todas, f.port_cats]);

  // começa na categoria que estava filtrada na página (ou em "Todas") e na foto clicada
  const ini = fotos[Math.max(0, Math.min(i, fotos.length - 1))];
  const [cat, setCat] = useState<string | null>(() => (fotos.length < todas.length && ini ? ini.categoria || SEM : null));
  const vis = useMemo(() => todas.filter((x) => !cat || x.categoria === cat), [todas, cat]);
  const [url, setUrl] = useState(ini?.url || todas[0]?.url);
  const k = Math.max(0, vis.findIndex((x) => x.url === url));
  const cur = vis[k];
  const ir = (n: number) => { if (vis.length) setUrl(vis[(n + vis.length) % vis.length].url); };
  const trocarCat = (c: string | null) => { setCat(c); const l = todas.filter((x) => !c || x.categoria === c); if (!l.some((x) => x.url === url)) setUrl(l[0]?.url); };

  // teclado e rolagem da página travada
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.key === "Escape") fechar(); else if (e.key === "ArrowRight") ir(k + 1); else if (e.key === "ArrowLeft") ir(k - 1); };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  });
  useEffect(() => { const o = document.body.style.overflow; document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = o; }; }, []);

  // apresentação automática (opcional)
  const [play, setPlay] = useState(false);
  useEffect(() => { if (!play || vis.length < 2) return; const t = setTimeout(() => ir(k + 1), 3500); return () => clearTimeout(t); });

  // faixa de miniaturas com rolagem automática contínua (pausa ao passar o mouse ou tocar)
  const faixa = useRef<HTMLDivElement>(null);
  const pausa = useRef(false);
  const [loop, setLoop] = useState(false);
  useEffect(() => {
    const el = faixa.current; if (!el) return;
    const medir = () => { const larg = el.scrollWidth / (loop ? 2 : 1); setLoop(larg > el.clientWidth + 8); };
    medir();
    const ro = new ResizeObserver(medir); ro.observe(el);
    return () => ro.disconnect();
  }, [vis, loop]);
  useEffect(() => {
    const el = faixa.current; if (!el || !loop) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0, ult = performance.now(), pos = el.scrollLeft;
    const passo = (t: number) => {
      const dt = t - ult; ult = t;
      if (pausa.current) pos = el.scrollLeft;
      else { pos += dt * 0.035; const meio = el.scrollWidth / 2; if (pos >= meio) pos -= meio; el.scrollLeft = pos; }
      raf = requestAnimationFrame(passo);
    };
    raf = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(raf);
  }, [loop, vis]);

  // deslizar o dedo na foto
  const toque = useRef<number | null>(null);

  if (!cur) return null;
  const mini = loop ? [...vis, ...vis] : vis;
  return (
    <div className="lbx" role="dialog" aria-modal="true" aria-label={`Portfólio de ${f.nome}`} onClick={(e) => { if (e.target === e.currentTarget) fechar(); }}>
      <div className="lbx-top">
        <div className="lbx-cats" role="tablist" aria-label="Categorias">
          {cats.length > 1 && <button role="tab" aria-selected={!cat} className={!cat ? "on" : ""} onClick={() => trocarCat(null)}>Todas <span>{todas.length}</span></button>}
          {cats.map((c) => <button key={c} role="tab" aria-selected={cat === c} className={cat === c || cats.length === 1 ? "on" : ""} onClick={() => trocarCat(c)}>{c} <span>{todas.filter((x) => x.categoria === c).length}</span></button>)}
        </div>
        <div className="lbx-acoes">
          <span className="lbx-cont">{k + 1} / {vis.length}</span>
          {vis.length > 1 && <button className="lbx-ic" onClick={() => setPlay(!play)} aria-label={play ? "Pausar apresentação" : "Apresentação automática"} title={play ? "Pausar" : "Apresentação automática"}>{play ? "❚❚" : "▶"}</button>}
          <button className="lbx-ic" onClick={fechar} aria-label="Fechar">✕</button>
        </div>
      </div>

      <div className="lbx-palco" onClick={(e) => { if (e.target === e.currentTarget) fechar(); }}
        onTouchStart={(e) => { toque.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => { if (toque.current == null) return; const d = e.changedTouches[0].clientX - toque.current; toque.current = null; if (Math.abs(d) > 40) ir(d < 0 ? k + 1 : k - 1); }}>
        {vis.length > 1 && <button className="lbx-seta esq" onClick={() => ir(k - 1)} aria-label="Foto anterior">‹</button>}
        <figure key={cur.url}>
          <img src={cur.url} alt={`${cur.categoria}, foto ${k + 1} de ${f.nome}`} />
          <figcaption>{cur.categoria} · {f.nome}</figcaption>
        </figure>
        {vis.length > 1 && <button className="lbx-seta dir" onClick={() => ir(k + 1)} aria-label="Próxima foto">›</button>}
      </div>

      {vis.length > 1 && (
        <div className={"lbx-faixa" + (loop ? " loop" : "")} ref={faixa}
          onMouseEnter={() => { pausa.current = true; }} onMouseLeave={() => { pausa.current = false; }}
          onTouchStart={() => { pausa.current = true; }} onTouchEnd={() => { setTimeout(() => { pausa.current = false; }, 2500); }}>
          {mini.map((x, j) => <button key={j} className={x.url === cur.url ? "on" : ""} onClick={() => setUrl(x.url)} aria-label={`Ver foto ${(j % vis.length) + 1}`} tabIndex={j >= vis.length ? -1 : 0}><img src={x.url} alt="" loading="lazy" /></button>)}
        </div>
      )}
    </div>
  );
}
