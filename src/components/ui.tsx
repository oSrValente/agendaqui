"use client";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { colorOf, initials, waUrl, digits } from "@/lib/formato";
import { AUTO, GLOGO, LOCKSVG, MOON, SUN, WALOGO } from "./icones";
import { DIAS, MESES, MESES_LONG } from "@/lib/constantes";
import { addDays, dow, fmtDate, iso, parse, today } from "@/lib/datas";
import type { Tema } from "@/lib/tipos";

export function Ico({ svg, className }: { svg: string; className?: string }) {
  return <span className={className} style={{ display: "inline-flex" }} dangerouslySetInnerHTML={{ __html: svg }} />;
}

export function Avatar({ id, nome, foto, size = 48, round }: { id: string; nome: string; foto?: string; size?: number; round?: boolean }) {
  const st: CSSProperties = { width: size, height: size, fontSize: Number((size / 2.8).toFixed(1)) };
  const cls = "avatar" + (round ? " round" : "");
  if (foto) return <img className={cls} src={foto} alt="" style={{ ...st, objectFit: "cover" }} />;
  return <div className={cls} style={{ ...st, background: colorOf(id || "x") }}>{initials(nome || "?")}</div>;
}

export function WaBtn({ tel, msg }: { tel?: string | null; msg?: string }) {
  if (digits(tel).length < 10) return null;
  return (
    <a className="btn sm wa" href={waUrl(tel!, msg)} target="_blank" rel="noopener" aria-label="Mandar mensagem no WhatsApp">
      <Ico svg={WALOGO} />WhatsApp
    </a>
  );
}

export function Lock() {
  return <span className="lock" aria-hidden="true"><Ico svg={LOCKSVG} />Bloqueado para edição</span>;
}

/** arrastar para o lado chama onPrev/onNext (muda semana ou mês) */
export function useSwipe(onPrev: () => void, onNext: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const cb = useRef({ onPrev, onNext });
  cb.current = { onPrev, onNext };
  useEffect(() => {
    const g = ref.current; if (!g) return;
    let a: { x: number; y: number; id: number; mov: boolean } | null = null; let bloq = false;
    const down = (e: PointerEvent) => { if (e.button > 0) return; a = { x: e.clientX, y: e.clientY, id: e.pointerId, mov: false }; };
    const move = (e: PointerEvent) => {
      if (!a || e.pointerId !== a.id) return; const dx = e.clientX - a.x, dy = e.clientY - a.y;
      if (!a.mov && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) a.mov = true;
      if (a.mov) { g.classList.add("drag"); g.style.transform = `translateX(${Math.max(-60, Math.min(60, dx * 0.4))}px)`; }
    };
    const fim = (e: PointerEvent, cancel: boolean) => {
      if (!a || e.pointerId !== a.id) return; const x = a; a = null; const dx = e.clientX - x.x, dy = e.clientY - x.y;
      g.style.transform = ""; g.classList.remove("drag");
      if (cancel || !x.mov || Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      bloq = true; setTimeout(() => (bloq = false), 350);
      const dir = dx < 0 ? 1 : -1;
      if (dir > 0) cb.current.onNext(); else cb.current.onPrev();
      g.classList.remove("slide-l", "slide-r"); void g.offsetWidth; g.classList.add(dir > 0 ? "slide-l" : "slide-r");
    };
    const up = (e: PointerEvent) => fim(e, false), cancel = (e: PointerEvent) => fim(e, true);
    const click = (e: MouseEvent) => { if (bloq) { e.stopPropagation(); e.preventDefault(); bloq = false; } };
    g.addEventListener("pointerdown", down); window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", cancel);
    g.addEventListener("click", click, true);
    return () => { g.removeEventListener("pointerdown", down); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", cancel); g.removeEventListener("click", click, true); };
  }, []);
  return ref;
}

export type InfoDia = { dis: boolean; livres: number; aberto: boolean };

/** calendário do mês usado para escolher o dia do agendamento */
export function CalendarioMes({ month, setMonth, sel, onSel, info, minMonth, maxMonth }: {
  month: string; setMonth: (m: string) => void; sel: string | null; onSel: (d: string) => void;
  info: (ds: string) => InfoDia; minMonth?: string; maxMonth?: string;
}) {
  const [y, mo] = month.split("-").map(Number);
  const first = new Date(y, mo - 1, 1), days = new Date(y, mo, 0).getDate(); const t = today();
  const mudar = (dir: number) => {
    const n = iso(new Date(y, mo - 1 + dir, 1)).slice(0, 7);
    if ((minMonth && n < minMonth) || (maxMonth && n > maxMonth)) return;
    setMonth(n);
  };
  const ref = useSwipe(() => mudar(-1), () => mudar(1));
  const cells: ReactNode[] = DIAS.map((d) => <div className="wd" key={"h" + d}>{d.slice(0, 3)}</div>);
  for (let i = 0; i < first.getDay(); i++) cells.push(<div key={"v" + i} />);
  for (let d = 1; d <= days; d++) {
    const ds = iso(new Date(y, mo - 1, d)); const x = info(ds);
    const cls = [ds === sel ? "sel" : "", ds === t ? "today" : "", x.aberto && ds >= t && !x.livres ? "full" : ""].join(" ");
    const lbl = `${d} de ${MESES_LONG[mo - 1]}: ${x.dis ? "fechado" : x.livres ? x.livres + " horários livres" : "lotado"}`;
    cells.push(<button key={ds} className={cls} disabled={x.dis} aria-label={lbl} title={lbl} onClick={() => onSel(ds)}>{d}{!x.dis && <i />}</button>);
  }
  return (
    <div className="stack calbox" style={{ gap: 8 }}>
      <div className="calhead">
        <button className="btn sm" onClick={() => mudar(-1)} disabled={!!minMonth && month <= minMonth} aria-label="Mês anterior">‹</button>
        <b>{MESES_LONG[mo - 1]} {y}</b>
        <button className="btn sm" onClick={() => mudar(1)} disabled={!!maxMonth && month >= maxMonth} aria-label="Próximo mês">›</button>
      </div>
      <div className="cal" ref={ref}>{cells}</div>
      <div className="legend"><span><i style={{ background: "var(--ok)" }} />Tem horário livre</span><span><i style={{ background: "var(--bad)" }} />Lotado</span><span><i style={{ background: "var(--line)" }} />Fechado</span></div>
    </div>
  );
}

export type EstadoSemana = { anchor: string; exp: boolean; sel: string | null };

/** calendário semanal com setinha que abre o mês, e pontinhos nos dias com agendamento */
export function Semana({ cont, w, setW }: { cont: Record<string, number>; w: EstadoSemana; setW: (w: EstadoSemana) => void }) {
  const t = today();
  const nav = (dir: number) => {
    if (w.exp) { const d = parse(w.anchor); setW({ ...w, anchor: iso(new Date(d.getFullYear(), d.getMonth() + dir, 1)) }); }
    else setW({ ...w, anchor: addDays(w.anchor, 7 * dir) });
  };
  const ref = useSwipe(() => nav(-1), () => nav(1));
  const cell = (ds: string, dim: boolean) => {
    const d = parse(ds), n = cont[ds] || 0; const lbl = `${fmtDate(ds)}: ${n ? n + (n === 1 ? " agendamento" : " agendamentos") : "livre"}`;
    return (
      <button key={ds} className={`wd-day ${ds === t ? "today" : ""} ${ds === w.sel ? "sel" : ""} ${dim ? "dim" : ""} ${ds < t ? "past" : ""}`} aria-label={lbl} title={lbl}
        onClick={() => { const sel = w.sel === ds ? null : ds; setW({ ...w, sel, anchor: sel || w.anchor }); }}>
        <small>{DIAS[d.getDay()].slice(0, 3)}</small><b>{d.getDate()}</b><span className="dots">{Array.from({ length: Math.min(n, 3) }, (_, i) => <i key={i} />)}</span>
      </button>
    );
  };
  const grid: ReactNode[] = [];
  if (!w.exp) { const st = addDays(w.anchor, -dow(w.anchor)); for (let i = 0; i < 7; i++) grid.push(cell(addDays(st, i), false)); }
  else {
    const a = parse(w.anchor); const first = new Date(a.getFullYear(), a.getMonth(), 1); const st = addDays(iso(first), -first.getDay());
    const last = new Date(a.getFullYear(), a.getMonth() + 1, 0); const weeks = Math.ceil((first.getDay() + last.getDate()) / 7);
    for (let i = 0; i < weeks * 7; i++) { const ds = addDays(st, i); grid.push(cell(ds, parse(ds).getMonth() !== a.getMonth())); }
  }
  const a0 = parse(w.anchor); const title = `${MESES_LONG[a0.getMonth()]} ${a0.getFullYear()}`;
  const showHoje = w.sel || !(w.exp ? w.anchor.slice(0, 7) === t.slice(0, 7) : addDays(w.anchor, -dow(w.anchor)) === addDays(t, -dow(t)));
  return (
    <section className={`weekcal ${w.exp ? "exp" : ""}`} aria-label="Calendário">
      <div className="wk-head"><b>{title}</b><span className="wk-sp" />
        {showHoje && <button className="wk-link" onClick={() => setW({ anchor: t, exp: w.exp, sel: null })}>Hoje</button>}
        <button className="wk-arrow" onClick={() => nav(-1)} aria-label={w.exp ? "Mês anterior" : "Semana anterior"}>‹</button>
        <button className="wk-arrow" onClick={() => nav(1)} aria-label={w.exp ? "Próximo mês" : "Próxima semana"}>›</button>
      </div>
      <div className="wk-grid" ref={ref}>{DIAS.map((d) => <span className="wd-h" key={d}>{d[0]}</span>)}{grid}</div>
      <button className="wk-handle" onClick={() => setW({ ...w, exp: !w.exp })} aria-expanded={w.exp} aria-label={w.exp ? "Fechar calendário do mês" : "Abrir calendário do mês"}>
        <svg width="22" height="12" viewBox="0 0 22 12" aria-hidden="true"><path d="M3 3l8 6 8-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
    </section>
  );
}

export function TemaCard({ tema, setTema }: { tema: Tema; setTema: (t: Tema) => void }) {
  const o = (v: Tema, ic: string, t: string) => (
    <label className={tema === v ? "on" : ""}><input type="radio" name="tema" value={v} checked={tema === v} onChange={() => setTema(v)} /><Ico svg={ic} />{t}</label>
  );
  return (
    <div className="card stack"><h3>Aparência</h3>
      <div className="seg">{o("auto", AUTO, "Automático")}{o("claro", SUN, "Claro")}{o("escuro", MOON, "Escuro")}</div>
      <p className="muted" style={{ fontSize: ".8rem" }}>Automático segue o tema do seu aparelho.</p>
    </div>
  );
}

/** Etapa 2: a conexão real com a Google Agenda entra aqui */
export function GoogleAgendaCard() {
  return (
    <div className="card stack"><div className="secthead"><h3>Google Agenda</h3><span className="soon">Em breve</span></div>
      <p className="muted" style={{ fontSize: ".9rem" }}>Já dá para mandar qualquer agendamento para a sua Google Agenda: abra o agendamento e toque em <b>Google Agenda</b>. Em breve a ligação será automática, com remarcações e cancelamentos atualizados sozinhos.</p>
      <button className="btn" disabled><Ico svg={GLOGO} />Conectar Google Agenda</button>
    </div>
  );
}

/** Etapa 2: a conexão real com o Perfil da Empresa no Google entra aqui */
export function GoogleEmpresaCard() {
  return (
    <div className="card stack"><div className="secthead"><h3>Google Empresas</h3><span className="soon">Em breve</span></div>
      <p className="muted" style={{ fontSize: ".9rem" }}>Em breve você vai poder conectar o Perfil da Empresa no Google (o antigo Google Meu Negócio) para manter seus dados iguais nos dois lugares e receber agendamentos de quem encontra você no Google Maps.</p>
      <button className="btn" disabled><Ico svg={GLOGO} />Conectar ao Google Empresas</button>
    </div>
  );
}

export function Carregando({ texto = "Carregando…" }: { texto?: string }) {
  return <div className="loading">{texto}</div>;
}

export const fmtDiaCurto = (ds: string) => { const d = parse(ds); return `${DIAS[d.getDay()]} ${d.getDate()} ${MESES[d.getMonth()]}`; };
