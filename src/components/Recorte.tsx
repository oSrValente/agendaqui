"use client";
import { useCallback, useEffect, useRef, useState } from "react";

type Opcoes = { aspecto: number; redondo?: boolean; largura: number; titulo?: string };
type Pedido = Opcoes & { file: File; fim: (f: File | null) => void };

/** Reenquadrar uma foto antes de enviar: arrastar para mover e aproximar/afastar. */
export function useRecorte() {
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const pedir = useCallback((file: File, o: Opcoes) => new Promise<File | null>((fim) => setPedido({ ...o, file, fim })), []);
  const el = pedido ? <Recorte p={pedido} fechar={(f) => { pedido.fim(f); setPedido(null); }} /> : null;
  return [el, pedir] as const;
}

function Recorte({ p, fechar }: { p: Pedido; fechar: (f: File | null) => void }) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [erro, setErro] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [larg, setLarg] = useState(320);
  const arr = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const alt = larg / p.aspecto;

  useEffect(() => {
    const u = URL.createObjectURL(p.file); const i = new Image();
    i.onload = () => setImg(i); i.onerror = () => setErro(true); i.src = u;
    return () => URL.revokeObjectURL(u);
  }, [p.file]);
  useEffect(() => {
    const medir = () => setLarg(Math.min(440, (caixa.current?.clientWidth || 320)));
    medir(); window.addEventListener("resize", medir); return () => window.removeEventListener("resize", medir);
  }, []);

  const base = img ? Math.max(larg / img.naturalWidth, alt / img.naturalHeight) : 1;
  const esc = base * zoom;
  const w = img ? img.naturalWidth * esc : 0, h = img ? img.naturalHeight * esc : 0;
  const prender = useCallback((x: number, y: number) => ({ x: Math.min(0, Math.max(larg - w, x)), y: Math.min(0, Math.max(alt - h, y)) }), [larg, alt, w, h]);
  // centraliza quando a imagem abre
  useEffect(() => { if (img) setPos({ x: (larg - img.naturalWidth * base) / 2, y: (alt - img.naturalHeight * base) / 2 }); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [img, larg]);
  useEffect(() => { setPos((q) => prender(q.x, q.y)); }, [prender]);

  function mudarZoom(z: number) {
    // aproxima mantendo o centro do quadro no lugar
    const cx = larg / 2, cy = alt / 2; const k = z / zoom;
    setZoom(z); setPos(prenderCom(z, cx - (cx - pos.x) * k, cy - (cy - pos.y) * k));
  }
  function prenderCom(z: number, x: number, y: number) {
    const ww = img!.naturalWidth * base * z, hh = img!.naturalHeight * base * z;
    return { x: Math.min(0, Math.max(larg - ww, x)), y: Math.min(0, Math.max(alt - hh, y)) };
  }

  async function pronto() {
    if (!img) return;
    const outW = p.largura, outH = Math.round(p.largura / p.aspecto), f = outW / larg;
    const c = document.createElement("canvas"); c.width = outW; c.height = outH;
    const g = c.getContext("2d")!; g.fillStyle = "#fff"; g.fillRect(0, 0, outW, outH);
    g.imageSmoothingQuality = "high";
    g.drawImage(img, pos.x * f, pos.y * f, w * f, h * f);
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.88));
    fechar(blob ? new File([blob], "foto.jpg", { type: "image/jpeg" }) : null);
  }

  return (
    <div className="overlay" onClick={(e) => { if (e.target === e.currentTarget) fechar(null); }}>
      <div className="modal recorte" role="dialog" aria-modal="true" aria-label="Ajustar foto">
        <div className="row" style={{ justifyContent: "space-between", flexWrap: "nowrap" }}>
          <h2>{p.titulo || "Ajustar foto"}</h2><button className="btn sm" onClick={() => fechar(null)} aria-label="Fechar">✕</button></div>
        <p className="muted" style={{ fontSize: ".85rem" }}>Arraste a foto para enquadrar e use a barra para aproximar.</p>
        <div ref={caixa} style={{ width: "100%" }}>
          {erro ? <p className="muted">Não consegui abrir essa imagem. Tente um arquivo JPG ou PNG.</p> : (
            <div className={"rframe" + (p.redondo ? " redondo" : "")} style={{ width: larg, height: alt }}
              onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture?.(e.pointerId); arr.current = { x: e.clientX, y: e.clientY, px: pos.x, py: pos.y }; }}
              onPointerMove={(e) => { const a = arr.current; if (a) setPos(prender(a.px + e.clientX - a.x, a.py + e.clientY - a.y)); }}
              onPointerUp={() => { arr.current = null; }} onPointerCancel={() => { arr.current = null; }}
              onWheel={(e) => { if (img) mudarZoom(Math.min(4, Math.max(1, zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08)))); }}>
              {img && <img src={img.src} alt="" draggable={false} style={{ width: w, height: h, transform: `translate(${pos.x}px, ${pos.y}px)` }} />}
            </div>)}
        </div>
        <label className="field"><span>Aproximar</span><input type="range" min={1} max={4} step={0.01} value={zoom} disabled={!img} onChange={(e) => mudarZoom(Number(e.target.value))} /></label>
        <div className="row"><button className="btn primary" onClick={pronto} disabled={!img}>Usar esta foto</button><button className="btn" onClick={() => fechar(null)}>Cancelar</button></div>
      </div>
    </div>
  );
}
