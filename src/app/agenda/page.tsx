"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useApp } from "@/components/App";
import { Protegido } from "@/components/Protegido";
import { Ticket } from "@/components/Ticket";
import { Avatar, Barra, Carregando, Semana, type EstadoSemana } from "@/components/ui";
import { fornecedoresPorIds, minhasAvaliacoes, notasClientes, reservasDoCliente } from "@/lib/dados";
import { Estrelas } from "@/components/Estrelas";
import { supa } from "@/lib/supabase/client";
import { fmtDate, today } from "@/lib/datas";
import { msgErro } from "@/lib/formato";
import { isPast, statusReal, vivo } from "@/lib/regras";
import type { Avaliacao, Fornecedor, Reserva } from "@/lib/tipos";

export default function Page() { return <Protegido><AgendaCliente /></Protegido>; }

function AgendaCliente() {
  const app = useApp(); const c = app.perfil!;
  const [rs, setRs] = useState<Reserva[] | null>(null);
  const [fs, setFs] = useState<Record<string, Fornecedor>>({});
  /** avaliações que a pessoa já deu, por agendamento */
  const [avs, setAvs] = useState<Record<string, Avaliacao>>({});
  /** nota da pessoa como cliente (dada pelos profissionais, sem dizer quem) */
  const [minhaNota, setMinhaNota] = useState<{ media: number; qtd: number } | null>(null);
  /** profissionais em que a pessoa marcou "Sou cliente" */
  const [vinc, setVinc] = useState<{ fornecedor_id: string; ativo: boolean }[]>([]);
  const [w, setW] = useState<EstadoSemana>({ anchor: today(), exp: false, sel: null });
  // volta do pagamento com cartão no Mercado Pago
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("pagamento");
    if (!q) return;
    if (q === "paga") app.aviso("Agendamento confirmado", "Pagamento aprovado. Seu horário está garantido.");
    else if (q === "devolvida") app.aviso("Horário não está mais livre", "Seu pagamento chegou depois do prazo e o horário já foi ocupado. O valor foi devolvido.");
    else if (q === "pendente") app.toast("Pagamento em análise. Assim que for aprovado, o agendamento é confirmado sozinho.");
    else app.toast("O pagamento não foi concluído. Você pode tentar de novo pela agenda.");
    const u = new URL(window.location.href); u.searchParams.delete("pagamento"); window.history.replaceState(null, "", u.toString());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // clicar em "Agenda" de novo volta ao início: tira o dia selecionado e volta para esta semana
  useEffect(() => {
    const voltar = () => { setW((x) => ({ ...x, anchor: today(), sel: null })); window.scrollTo({ top: 0, behavior: "smooth" }); };
    window.addEventListener("agenda:inicio", voltar); return () => window.removeEventListener("agenda:inicio", voltar);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const r = await reservasDoCliente(c.id);
        const { data: v } = await supa().from("vinculos").select("fornecedor_id, ativo").eq("cliente_id", c.id);
        const vs = (v || []) as { fornecedor_id: string; ativo: boolean }[];
        minhasAvaliacoes(c.id).then(setAvs);
        notasClientes([c.id]).then((n) => setMinhaNota(n[c.id] || null));
        const f = await fornecedoresPorIds([...new Set([...r.map((x) => x.fornecedor_id), ...vs.map((x) => x.fornecedor_id)])]);
        setFs(Object.fromEntries(f.map((x) => [x.id, x]))); setVinc(vs); setRs(r);
      } catch (e) { app.toast(msgErro(e)); setRs([]); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.id, app.versao]);

  const cont = useMemo(() => { const o: Record<string, number> = {}; (rs || []).forEach((b) => { if (vivo(b)) o[b.data] = (o[b.data] || 0) + 1; }); return o; }, [rs]);
  if (!rs) return <Carregando />;
  void app.tick;
  const next = rs.filter((b) => vivo(b) && !isPast(b));
  const hist = rs.filter((b) => !vivo(b) || isPast(b)).reverse();
  const cancelados = hist.filter((b) => ["cancelada", "expirada"].includes(statusReal(b)));
  const feitos = hist.filter((b) => !cancelados.includes(b));
  // todos com quem já agendou (mesmo cancelado) e os que marcou "Sou cliente"
  // e tira os que a pessoa desmarcou em "Sou cliente"
  const fora = new Set(vinc.filter((x) => !x.ativo).map((x) => x.fornecedor_id));
  const pids = [...new Set([...rs.map((b) => b.fornecedor_id), ...vinc.filter((x) => x.ativo).map((x) => x.fornecedor_id)])].filter((id) => id !== app.fornecedor?.id && !fora.has(id));
  const asProv = !!app.fornecedor;
  const tk = (b: Reserva) => <Ticket key={b.id} b={b} ctx="cliente" f={fs[b.fornecedor_id]} av={avs[b.id] || null}
    onAvaliou={(a) => setAvs((x) => { const n = { ...x }; if (a) n[b.id] = a as Avaliacao; else delete n[b.id]; return n; })} />;

  return (
    <>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 18, alignItems: "flex-end" }}>
        <div><div className="label">{asProv ? "Sua conta de cliente" : "Área do cliente"}</div>
          <div className="row" style={{ marginTop: 4, flexWrap: "nowrap" }}><Avatar id={c.id} nome={c.nome} foto={c.foto || app.fornecedor?.foto} size={52} round />
            <div><h1>Olá, {c.nome.split(" ")[0]}</h1>{c.profissao && <div className="muted">{c.profissao}</div>}
              {minhaNota && <div title="Média das notas que os profissionais deram a você. Ninguém vê quem avaliou." style={{ marginTop: 2 }}><span className="muted" style={{ fontSize: ".82rem" }}>Sua nota como cliente </span><Estrelas media={minhaNota.media} qtd={minhaNota.qtd} size={13} /></div>}</div></div>
          {asProv && <p className="muted" style={{ marginTop: 4 }}>Aqui ficam os horários que você marcou com outros profissionais.</p>}
        </div>
        <Link className="btn primary" href="/">Novo agendamento</Link>
      </div>
      <Semana cont={cont} w={w} setW={setW} />
      <div className="profile">
        <div className="stack">
          {w.sel ? (() => { const bs = rs.filter((b) => b.data === w.sel); return <>
            <div className="secthead"><h2>{w.sel === today() ? "Hoje" : fmtDate(w.sel)}</h2><button className="btn sm" onClick={() => setW({ ...w, sel: null })}>Ver todos</button></div>
            {bs.length ? bs.map(tk) : <div className="empty">Nenhum agendamento neste dia.</div>}</>; })() : <>
            <h2>Próximos agendamentos</h2>
            {next.length ? next.map(tk) : <div className="empty">Você não tem horários marcados. <Link href="/">Buscar um profissional</Link></div>}
            {feitos.length > 0 && <Barra titulo="Histórico" qtd={feitos.length} style={{ marginTop: 12 }}>{feitos.map(tk)}</Barra>}
            {cancelados.length > 0 && <Barra titulo="Cancelados" qtd={cancelados.length}>{cancelados.map(tk)}</Barra>}
          </>}
        </div>
        <aside className="stack">
          <div className="card stack"><h3>Meus profissionais</h3>
            {pids.length ? pids.map((id) => { const p = fs[id]; if (!p) return null; const n = rs.filter((b) => b.fornecedor_id === id && (vivo(b) || isPast(b)) && statusReal(b) !== "expirada" && statusReal(b) !== "cancelada").length; return (
              <div key={id} className="row" style={{ flexWrap: "nowrap" }}><Avatar id={p.id} nome={p.nome} foto={p.foto} size={38} />
                <div style={{ minWidth: 0, flex: 1 }}><Link href={`/f/${p.slug}`}><b>{p.nome}</b></Link><div className="muted" style={{ fontSize: ".8rem" }}>{p.categorias.join(", ")} · {n} {n === 1 ? "atendimento" : "atendimentos"}</div></div>
                <button className="btn sm" onClick={() => app.agendar({ fornecedorId: p.id })}>Agendar</button></div>); })
              : <p className="muted">Os profissionais que você é cliente aparecem aqui.</p>}
          </div>
        </aside>
      </div>
    </>
  );
}
