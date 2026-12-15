"use client";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useApp } from "@/components/App";
import { Protegido } from "@/components/Protegido";
import { Ticket } from "@/components/Ticket";
import { Avatar, Barra, Carregando, Semana, type EstadoSemana } from "@/components/ui";
import { notasClientes, notasDadas, perfisPorIds, reservasDoFornecedor } from "@/lib/dados";
import { addDays, fmtDate, today } from "@/lib/datas";
import { brl, msgErro } from "@/lib/formato";
import { isOpen, isPast, statusReal, vivo } from "@/lib/regras";
import type { Fornecedor, Perfil, Reserva, AvaliacaoCliente } from "@/lib/tipos";
import { CompartilharLink } from "@/components/CompartilharLink";

export default function Page() { return <Protegido fornecedor><Suspense fallback={<Carregando />}><Painel /></Suspense></Protegido>; }

function Painel() {
  const app = useApp(); const router = useRouter(); const sp = useSearchParams();
  const p = app.fornecedor!;
  const aba = sp.get("aba");
  const [rs, setRs] = useState<Reserva[] | null>(null);
  const [clis, setClis] = useState<Record<string, Perfil>>({});
  const [w, setW] = useState<EstadoSemana>({ anchor: today(), exp: false, sel: null });
  // clicar em "Agenda" de novo volta ao início: tira o dia selecionado e volta para esta semana
  useEffect(() => {
    const voltar = () => { setW((x) => ({ ...x, anchor: today(), sel: null })); window.scrollTo({ top: 0, behavior: "smooth" }); };
    window.addEventListener("agenda:inicio", voltar); return () => window.removeEventListener("agenda:inicio", voltar);
  }, []);

  useEffect(() => { if (!app.modoCliente) return; app.setModo("fornecedor"); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // links antigos (/painel?aba=...) agora abrem na página do profissional
  useEffect(() => { if (aba && aba !== "reservas") router.replace(`/f/${p.slug}?aba=${aba}${sp.get("novo") ? "&novo=1" : ""}`); }, [aba, p.slug, router, sp]);
  useEffect(() => {
    (async () => {
      try { const r = await reservasDoFornecedor(p.id); setClis(await perfisPorIds(r.map((x) => x.cliente_id || ""))); setRs(r); }
      catch (e) { app.toast(msgErro(e)); setRs([]); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.id, app.versao]);

  const cont = useMemo(() => { const o: Record<string, number> = {}; (rs || []).forEach((b) => { if (vivo(b)) o[b.data] = (o[b.data] || 0) + 1; }); return o; }, [rs]);
  if (!rs) return <Carregando />;
  void app.tick;
  const next = rs.filter((b) => vivo(b) && !isPast(b));
  const hoje = next.filter((b) => b.data === today()).length;
  const sem = next.filter((b) => b.data <= addDays(today(), 6));
  const pend = next.filter((b) => b.status === "pendente").length;

  return (
    <>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 16, alignItems: "flex-end" }}>
        <div className="row" style={{ flexWrap: "nowrap" }}><Avatar id={p.id} nome={p.nome} foto={p.foto} size={56} /><div><div className="label">Agenda do profissional</div><h1 style={{ marginTop: 4 }}>{p.nome}</h1></div></div>
        <div className="row" style={{ gap: 20, alignItems: "flex-end" }}><div className="stat">
          <div><span className="label">Hoje</span><b>{hoje}</b></div><div><span className="label">Próx. 7 dias</span><b>{sem.length}</b></div>
          <div><span className="label">Pendentes</span><b>{pend}</b></div></div></div>
      </div>
      <div style={{ marginBottom: 16 }}><CompartilharLink p={p} compacto /></div>
      <Semana cont={cont} w={w} setW={setW} />
      <AbaReservas p={p} rs={rs} clis={clis} sel={w.sel} limpar={() => setW({ ...w, sel: null })} />
    </>
  );
}

function AbaReservas({ p, rs, clis, sel, limpar }: { p: Fornecedor; rs: Reserva[]; clis: Record<string, Perfil>; sel: string | null; limpar: () => void }) {
  const app = useApp();
  /** notas que este profissional já deu aos clientes, por agendamento */
  const [avs, setAvs] = useState<Record<string, AvaliacaoCliente>>({});
  const [notas, setNotas] = useState<Record<string, Perfil["nota_cliente"]>>({});
  useEffect(() => { notasDadas(p.id).then(setAvs); }, [p.id, app.versao]);
  const avaliou = (b: Reserva, a: AvaliacaoCliente | null) => {
    setAvs((x) => { const n = { ...x }; if (a) n[b.id] = a; else delete n[b.id]; return n; });
    // atualiza a média do cliente na tela
    if (b.cliente_id) { const id = b.cliente_id; notasClientes([id]).then((r) => setNotas((x) => ({ ...x, [id]: r[id] || null }))); }
  };
  const cliDe = (b: Reserva) => { const c = b.cliente_id ? clis[b.cliente_id] : undefined; return c && b.cliente_id! in notas ? { ...c, nota_cliente: notas[b.cliente_id!] } : c; };
  const tk = (b: Reserva) => <Ticket key={b.id} b={b} ctx="fornecedor" f={p} cli={cliDe(b)} av={avs[b.id] || null} onAvaliou={(a) => avaliou(b, a as AvaliacaoCliente | null)} />;
  if (sel) {
    const bs = rs.filter((b) => b.data === sel);
    return <div className="stack" style={{ gap: 0 }}>
      <div className="secthead" style={{ marginBottom: 12 }}><h2>{sel === today() ? "Hoje" : fmtDate(sel)}</h2>
        <div className="row"><button className="btn sm" onClick={limpar}>Ver todas as próximas</button>
          {sel >= today() && isOpen(p, sel) && <button className="btn sm primary" onClick={() => app.agendar({ fornecedorId: p.id, data: sel })}>+ Reserva neste dia</button>}</div></div>
      {bs.length ? <div className="stack">{bs.map(tk)}</div> : <div className="empty">Nenhuma reserva neste dia.{!isOpen(p, sel) && " Você não atende neste dia."}</div>}
    </div>;
  }
  const next = rs.filter((b) => vivo(b) && !isPast(b));
  const groups: Record<string, Reserva[]> = {}; next.forEach((b) => (groups[b.data] = groups[b.data] || []).push(b));
  const past = rs.filter((b) => !vivo(b) || isPast(b)).reverse();
  const cancelados = past.filter((b) => ["cancelada", "expirada"].includes(statusReal(b)));
  const feitos = past.filter((b) => !cancelados.includes(b));
  return <div className="stack" style={{ gap: 0 }}>
    <div className="row" style={{ justifyContent: "space-between", marginBottom: 12 }}><h2>Próximas reservas</h2><button className="btn primary" onClick={() => app.agendar({ fornecedorId: p.id })}>+ Nova reserva</button></div>
    {Object.keys(groups).length ? Object.entries(groups).map(([d, bs]) => <div key={d} className="stack" style={{ marginBottom: 16 }}><div className="label">{d === today() ? "Hoje" : fmtDate(d)} · {bs.length} {bs.length === 1 ? "reserva" : "reservas"}</div>{bs.map(tk)}</div>)
      : <div className="empty">Nenhuma reserva futura ainda.</div>}
    {feitos.length > 0 && <Barra titulo="Histórico" qtd={feitos.length} style={{ marginTop: 20 }}>{feitos.map(tk)}</Barra>}
    {cancelados.length > 0 && <Barra titulo="Cancelados" qtd={cancelados.length} style={{ marginTop: 12 }}>{cancelados.map(tk)}</Barra>}
  </div>;
}

