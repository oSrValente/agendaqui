"use client";
import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useApp } from "@/components/App";
import { Protegido } from "@/components/Protegido";
import { Ticket } from "@/components/Ticket";
import { Avatar, Carregando, GoogleAgendaCard, GoogleEmpresaCard, Ico, Lock, Semana, TemaCard, WaBtn, type EstadoSemana } from "@/components/ui";
import { GLOGO } from "@/components/icones";
import { apagarFoto, perfisPorIds, reservasDoFornecedor, subirFoto } from "@/lib/dados";
import { addDays, fmtBR, fmtDate, toHM, toMin, today } from "@/lib/datas";
import { brl, buscaGoogle, digits, initials, msgErro } from "@/lib/formato";
import { coverStyle, exigido, isOpen, isPast, lerLinkMaps, pagTexto, statusReal, vivo } from "@/lib/regras";
import { CATS, DIAS_LONG, MAPSRE, MAXPORT, ORDEM, UFN } from "@/lib/constantes";
import { useCidades } from "@/lib/cidades";
import { supa } from "@/lib/supabase/client";
import type { Fornecedor, Horarios, PagModo, Perfil, Reserva, Servico } from "@/lib/tipos";

export default function Page() { return <Protegido fornecedor><Suspense fallback={<Carregando />}><Painel /></Suspense></Protegido>; }

const ABAS: [string, string][] = [["reservas", "Agenda"], ["clientes", "Clientes"], ["servicos", "Serviços e preços"], ["agenda", "Dias e horários"], ["pagamento", "Regras e pagamento"], ["fotos", "Fotos e portfólio"], ["perfil", "Perfil e Google"]];

function Painel() {
  const app = useApp(); const router = useRouter(); const sp = useSearchParams();
  const p = app.fornecedor!;
  const aba = sp.get("aba") || "reservas";
  const [rs, setRs] = useState<Reserva[] | null>(null);
  const [clis, setClis] = useState<Record<string, Perfil>>({});
  const [w, setW] = useState<EstadoSemana>({ anchor: today(), exp: false, sel: null });

  useEffect(() => { if (!app.modoCliente) return; app.setModo("fornecedor"); }, []); // eslint-disable-line react-hooks/exhaustive-deps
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
  const irAba = (k: string) => router.replace("/painel?aba=" + k, { scroll: false });
  const next = rs.filter((b) => vivo(b) && !isPast(b));
  const hoje = next.filter((b) => b.data === today()).length;
  const sem = next.filter((b) => b.data <= addDays(today(), 6));
  const pend = next.filter((b) => b.status === "pendente").length;
  const fat = sem.reduce((s, b) => s + Number(b.preco), 0);
  const setWAba = (n: EstadoSemana) => { setW(n); if (n.sel && aba !== "reservas") irAba("reservas"); };

  return (
    <>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 16, alignItems: "flex-end" }}>
        <div className="row" style={{ flexWrap: "nowrap" }}><Avatar id={p.id} nome={p.nome} foto={p.foto} size={56} /><div><div className="label">Painel do fornecedor</div><h1 style={{ marginTop: 4 }}>{p.nome}</h1></div></div>
        <div className="row" style={{ gap: 20, alignItems: "flex-end" }}><div className="stat">
          <div><span className="label">Hoje</span><b>{hoje}</b></div><div><span className="label">Próx. 7 dias</span><b>{sem.length}</b></div>
          <div><span className="label">Aguardando pgto.</span><b>{pend}</b></div><div><span className="label">Previsto 7 dias</span><b className="price" style={{ fontSize: "1.3rem" }}>{brl(fat)}</b></div></div></div>
      </div>
      <Semana cont={cont} w={w} setW={setWAba} />
      <div className="tabs">{ABAS.map(([k, t]) => <button key={k} className={aba === k ? "on" : ""} onClick={() => irAba(k)}>{t}</button>)}</div>
      {aba === "clientes" ? <AbaClientes p={p} rs={rs} clis={clis} />
        : aba === "servicos" ? <AbaServicos p={p} novo={sp.get("novo") === "1"} />
        : aba === "agenda" ? <AbaHorarios p={p} rs={rs} />
        : aba === "pagamento" ? <AbaPagamento p={p} />
        : aba === "fotos" ? <AbaFotos p={p} />
        : aba === "perfil" ? <AbaPerfil p={p} />
        : <AbaReservas p={p} rs={rs} clis={clis} sel={w.sel} limpar={() => setW({ ...w, sel: null })} />}
    </>
  );
}

function AbaReservas({ p, rs, clis, sel, limpar }: { p: Fornecedor; rs: Reserva[]; clis: Record<string, Perfil>; sel: string | null; limpar: () => void }) {
  const app = useApp();
  const tk = (b: Reserva) => <Ticket key={b.id} b={b} ctx="fornecedor" f={p} cli={b.cliente_id ? clis[b.cliente_id] : undefined} />;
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
  const past = rs.filter((b) => !vivo(b) || isPast(b)).reverse().slice(0, 10);
  return <div className="stack" style={{ gap: 0 }}>
    <div className="row" style={{ justifyContent: "space-between", marginBottom: 12 }}><h2>Próximas reservas</h2><button className="btn primary" onClick={() => app.agendar({ fornecedorId: p.id })}>+ Nova reserva</button></div>
    {Object.keys(groups).length ? Object.entries(groups).map(([d, bs]) => <div key={d} className="stack" style={{ marginBottom: 16 }}><div className="label">{d === today() ? "Hoje" : fmtDate(d)} · {bs.length} {bs.length === 1 ? "reserva" : "reservas"}</div>{bs.map(tk)}</div>)
      : <div className="empty">Nenhuma reserva futura ainda.</div>}
    {past.length > 0 && <><h2 style={{ margin: "20px 0 12px" }}>Anteriores e canceladas</h2><div className="stack">{past.map(tk)}</div></>}
  </div>;
}

type LinhaCli = { key: string; c?: Perfil; nome: string; tel: string; feitos: number; gasto: number; ultimo: string | null; proximo: Reserva | null };
function AbaClientes({ p, rs, clis }: { p: Fornecedor; rs: Reserva[]; clis: Record<string, Perfil> }) {
  const app = useApp(); const [q, setQ] = useState("");
  const map: Record<string, LinhaCli> = {};
  rs.forEach((b) => {
    const c = b.cliente_id ? clis[b.cliente_id] : undefined;
    const key = b.cliente_id ? "c:" + b.cliente_id : "a:" + (digits(b.avulso_tel) || String(b.avulso_nome).toLowerCase());
    const r = map[key] || (map[key] = { key, c, nome: c?.nome || b.avulso_nome || "Cliente", tel: c?.telefone || b.avulso_tel || "", feitos: 0, gasto: 0, ultimo: null, proximo: null });
    const st = statusReal(b); if (st === "cancelada" || st === "expirada") return;
    if (isPast(b)) { r.feitos++; r.gasto += Number(b.preco); if (!r.ultimo || b.data > r.ultimo) r.ultimo = b.data; }
    else if (!r.proximo || b.data + b.hora < r.proximo.data + r.proximo.hora) r.proximo = b;
  });
  const all = Object.values(map).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const qq = q.trim().toLowerCase();
  const list = qq ? all.filter((r) => r.nome.toLowerCase().includes(qq) || digits(r.tel).includes(digits(qq) || "#")) : all;
  return <>
    <div className="secthead" style={{ marginBottom: 12 }}><h2>Meus clientes <span className="muted" style={{ fontWeight: 400, fontSize: "1rem" }}>({all.length})</span></h2>
      <input type="search" placeholder="Buscar por nome ou telefone" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 280 }} /></div>
    {list.length ? <div className="clist">{list.map((r) => (
      <div key={r.key} className="card crow">
        <div className="row" style={{ flexWrap: "nowrap", minWidth: 0 }}>
          {r.c ? <Avatar id={r.c.id} nome={r.c.nome} foto={r.c.foto} size={44} round /> : <div className="avatar round" style={{ background: "var(--surface-2)", color: "var(--muted)", width: 44, height: 44, fontSize: 15 }}>{initials(r.nome)}</div>}
          <div style={{ minWidth: 0 }}><b>{r.nome}</b> {!r.c && <span className="chip">Sem cadastro</span>}
            <div className="muted" style={{ fontSize: ".85rem" }}>{[r.c?.profissao, r.tel, r.c?.cidade ? r.c.cidade + "/" + r.c.uf : ""].filter(Boolean).join(" · ")}</div></div>
        </div>
        <div className="cstats"><span><small>Atendimentos</small><b>{r.feitos}</b></span><span><small>Último</small><b>{r.ultimo ? fmtBR(r.ultimo) : "—"}</b></span>
          <span><small>Próximo</small><b>{r.proximo ? fmtDate(r.proximo.data) + ", " + r.proximo.hora : "—"}</b></span><span><small>Total gasto</small><b className="price">{brl(r.gasto)}</b></span></div>
        <div className="row" style={{ gap: 6 }}><WaBtn tel={r.tel} msg={`Olá, ${r.nome.split(" ")[0]}! Aqui é ${p.nome}.`} />
          <button className="btn sm primary" onClick={() => app.agendar(r.c ? { fornecedorId: p.id, clienteId: r.c.id } : { fornecedorId: p.id, avulso: { nome: r.nome, telefone: r.tel } })}>Agendar</button></div>
      </div>))}</div>
      : <div className="empty">{qq ? "Nenhum cliente encontrado com essa busca." : "Seus clientes aparecem aqui assim que fizerem o primeiro agendamento."}</div>}
  </>;
}

function AbaServicos({ p, novo }: { p: Fornecedor; novo: boolean }) {
  const app = useApp(); const router = useRouter();
  const novoSvc = (): Servico => ({ id: crypto.randomUUID(), fornecedor_id: p.id, nome: "", duracao: 60, preco: 0, ordem: 0 });
  const [draft, setDraft] = useState<Servico[] | null>(novo ? [...p.servicos.map((s) => ({ ...s })), novoSvc()] : null);
  const [env, setEnv] = useState(false);
  useEffect(() => { if (novo) router.replace("/painel?aba=servicos", { scroll: false }); }, [novo, router]);
  const upd = (id: string, k: keyof Servico, v: string) => setDraft(draft!.map((s) => (s.id === id ? { ...s, [k]: k === "nome" ? v : Number(v) || 0 } : s)));

  async function salvar() {
    if (!draft) return;
    if (draft.some((s) => !s.nome.trim())) { app.toast("Dê um nome para cada serviço."); return; }
    setEnv(true);
    try {
      const fora = p.servicos.filter((s) => !draft.find((d) => d.id === s.id)).map((s) => s.id);
      if (fora.length) { const { error } = await supa().from("servicos").delete().in("id", fora); if (error) throw error; }
      if (draft.length) {
        const { error } = await supa().from("servicos").upsert(draft.map((s, i) => ({ id: s.id, fornecedor_id: p.id, nome: s.nome.trim(), duracao: s.duracao, preco: s.preco, ordem: i })));
        if (error) throw error;
      }
      setDraft(null); await app.recarregar(); app.toast("Serviços salvos.");
    } catch (e) { app.toast(msgErro(e)); } finally { setEnv(false); }
  }

  if (draft) return (
    <div className="card stack"><div className="secthead"><h3>Editando serviços</h3></div>
      <div className="tablewrap"><table className="svcs"><thead><tr><th>Serviço</th><th style={{ width: 110 }}>Duração (min)</th><th style={{ width: 120 }}>Preço (R$)</th><th style={{ width: 60 }} /></tr></thead><tbody>
        {draft.map((s, i) => <tr key={s.id}>
          <td><input aria-label="Nome do serviço" value={s.nome} autoFocus={i === draft.length - 1 && !s.nome} onChange={(e) => upd(s.id, "nome", e.target.value)} /></td>
          <td><select aria-label="Duração" value={s.duracao} onChange={(e) => upd(s.id, "duracao", e.target.value)}>{[15, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300, 360, 480].map((m) => <option key={m} value={m}>{m}</option>)}</select></td>
          <td><input type="number" min="0" step="0.01" aria-label="Preço" value={s.preco} onChange={(e) => upd(s.id, "preco", e.target.value)} /></td>
          <td><button className="btn sm danger" aria-label="Remover" onClick={() => setDraft(draft.filter((x) => x.id !== s.id))}>✕</button></td></tr>)}
      </tbody></table></div>
      <div className="row"><button className="btn" onClick={() => setDraft([...draft, novoSvc()])}>+ Adicionar serviço</button></div>
      <div className="row"><button className="btn primary" onClick={salvar} disabled={env}>{env ? "Salvando…" : "Salvar serviços"}</button><button className="btn" onClick={() => setDraft(null)}>Cancelar</button></div>
    </div>
  );
  return (
    <div className="card stack"><div className="secthead"><h3>Serviços e preços</h3>
      <div className="row"><button className="btn sm primary" onClick={() => setDraft([...p.servicos.map((s) => ({ ...s })), novoSvc()])}>+ Adicionar serviço</button><button className="btn sm" onClick={() => setDraft(p.servicos.map((s) => ({ ...s })))}>Editar serviços</button></div></div><Lock />
      {!p.servicos.length ? <div className="empty">Nenhum serviço cadastrado ainda. Clique em <b>+ Adicionar serviço</b> para criar o primeiro, com nome, duração e preço.</div> : (
        <div className="tablewrap"><table className="svcs"><thead><tr><th>Serviço</th><th>Duração</th><th>Preço</th>{p.pag_modo !== "nenhum" && <th>Cobrado antecipado</th>}</tr></thead><tbody>
          {p.servicos.map((s) => <tr key={s.id}><td>{s.nome}</td><td>{s.duracao} min</td><td className="price">{brl(s.preco)}</td>{p.pag_modo !== "nenhum" && <td className="price">{brl(exigido(p, s.preco))}</td>}</tr>)}
        </tbody></table></div>)}
    </div>
  );
}

async function salvarForn(app: ReturnType<typeof useApp>, id: string, campos: Partial<Fornecedor>, msg: string) {
  const { error } = await supa().from("fornecedores").update(campos).eq("id", id);
  if (error) { app.toast(msgErro(error)); return false; }
  await app.recarregar(); app.toast(msg); return true;
}

function AbaHorarios({ p, rs }: { p: Fornecedor; rs: Reserva[] }) {
  const app = useApp();
  const [h, setH] = useState<Horarios | null>(null);
  const [bl, setBl] = useState("");
  const times: string[] = []; for (let m = 300; m <= 1410; m += 30) times.push(toHM(m));
  const blk = p.bloqueios.slice().sort().filter((d) => d >= today());
  const set = (d: number, k: string, v: string | boolean) => setH({ ...h!, [d]: { ...h![d], [k]: v } });

  async function salvar() {
    if (!h) return;
    if (!Object.values(h).some((x) => x.ativo)) { app.toast("Marque pelo menos um dia de atendimento."); return; }
    const n: Horarios = JSON.parse(JSON.stringify(h));
    for (const d of ORDEM) { const x = n[d]; if (!x.ativo) continue;
      if (toMin(x.fim) <= toMin(x.inicio)) { app.toast(`${DIAS_LONG[d]}: o fim precisa ser depois do início.`); return; }
      if (x.pausaIni) {
        if (!x.pausaFim || toMin(x.pausaFim) <= toMin(x.pausaIni)) { app.toast(`${DIAS_LONG[d]}: o fim da pausa precisa ser depois do início da pausa.`); return; }
        if (toMin(x.pausaIni) < toMin(x.inicio) || toMin(x.pausaFim) > toMin(x.fim)) { app.toast(`${DIAS_LONG[d]}: a pausa precisa ficar dentro do horário de atendimento.`); return; }
      } else x.pausaFim = "";
    }
    if (await salvarForn(app, p.id, { horarios: n }, "Horários salvos.")) setH(null);
  }
  function copiarSegunda() {
    if (!h) return; const n = { ...h };
    for (let d = 0; d < 7; d++) if (d !== 1 && n[d].ativo) n[d] = { ...n[1], ativo: true };
    setH(n); app.toast("Horário de segunda copiado. Clique em Salvar horários.");
  }
  async function bloquear() {
    if (!bl) { app.toast("Escolha uma data."); return; }
    const n = rs.filter((b) => b.data === bl && vivo(b)).length;
    if (await salvarForn(app, p.id, { bloqueios: [...new Set([...p.bloqueios, bl])] }, fmtDate(bl) + " bloqueado. Os horários livres desse dia foram retirados." + (n ? ` Atenção: ${n} ${n === 1 ? "reserva continua marcada" : "reservas continuam marcadas"}, remarque ou cancele.` : ""))) setBl("");
  }
  const opt = (blank?: string) => <>{blank && <option value="">{blank}</option>}{times.map((t) => <option key={t}>{t}</option>)}</>;

  return <div className="stack">
    {!h ? (
      <div className="card stack"><div className="secthead"><h3>Horário de cada dia</h3><button className="btn sm" onClick={() => setH(JSON.parse(JSON.stringify(p.horarios)))}>Editar</button></div><Lock />
        <div className="tablewrap"><table className="svcs"><thead><tr><th>Dia</th><th>Atendimento</th><th>Pausa</th></tr></thead><tbody>
          {ORDEM.map((d) => { const x = p.horarios[d]; return <tr key={d}><td><b>{DIAS_LONG[d]}</b></td><td className="price">{x?.ativo ? `${x.inicio} – ${x.fim}` : <span className="muted">Fechado</span>}</td><td className="price">{x?.ativo && x.pausaIni ? `${x.pausaIni} – ${x.pausaFim}` : <span className="muted">—</span>}</td></tr>; })}
        </tbody></table></div></div>
    ) : (
      <div className="card stack"><div className="secthead"><h3>Editando horário de cada dia</h3><button className="btn sm" onClick={copiarSegunda}>Copiar horário de segunda para os dias marcados</button></div>
        <div className="tablewrap"><table className="svcs week"><thead><tr><th>Dia</th><th>Atende</th><th>Início</th><th>Fim</th><th>Pausa início</th><th>Pausa fim</th></tr></thead><tbody>
          {ORDEM.map((d) => { const x = h[d]; return <tr key={d}><td><b>{DIAS_LONG[d]}</b></td>
            <td><input type="checkbox" checked={x.ativo} onChange={(e) => set(d, "ativo", e.target.checked)} aria-label={`Atende ${DIAS_LONG[d]}`} /></td>
            <td><select value={x.inicio} onChange={(e) => set(d, "inicio", e.target.value)}>{opt()}</select></td>
            <td><select value={x.fim} onChange={(e) => set(d, "fim", e.target.value)}>{opt()}</select></td>
            <td><select value={x.pausaIni} onChange={(e) => set(d, "pausaIni", e.target.value)}>{opt("Sem pausa")}</select></td>
            <td><select value={x.pausaFim} onChange={(e) => set(d, "pausaFim", e.target.value)}>{opt("—")}</select></td></tr>; })}
        </tbody></table></div>
        <div className="row"><button className="btn primary" onClick={salvar}>Salvar horários</button><button className="btn" onClick={() => setH(null)}>Cancelar</button>
          <span className="muted" style={{ fontSize: ".85rem" }}>Os horários livres saem de 30 em 30 minutos, descontando a pausa e as reservas já feitas.</span></div>
      </div>
    )}
    <div className="card stack"><h3>Folgas e dias bloqueados</h3>
      <p className="muted" style={{ fontSize: ".88rem" }}>Um dia bloqueado deixa de ter horários livres na busca, na sua página e no calendário de agendamento.</p>
      <div className="row" style={{ flexWrap: "nowrap", maxWidth: 420 }}><input type="date" min={today()} value={bl} onChange={(e) => setBl(e.target.value)} /><button className="btn" onClick={bloquear}>Bloquear dia</button></div>
      {blk.length ? <div className="stack" style={{ gap: 6, maxWidth: 420 }}>{blk.map((d) => { const n = rs.filter((b) => b.data === d && vivo(b)).length; return (
        <div key={d} className="row" style={{ justifyContent: "space-between" }}><span>{fmtDate(d)}{n > 0 && <> <span className="chip warn">{n} {n === 1 ? "reserva" : "reservas"} neste dia</span></>}</span>
          <button className="btn sm" onClick={() => salvarForn(app, p.id, { bloqueios: p.bloqueios.filter((x) => x !== d) }, "Dia liberado.")}>Liberar</button></div>); })}</div>
        : <p className="muted">Nenhum dia bloqueado. Use para feriados, férias ou compromissos.</p>}
    </div>
  </div>;
}

function AbaPagamento({ p }: { p: Fornecedor }) {
  const app = useApp();
  const [d, setD] = useState<{ modo: PagModo; pct: number; pix: string } | null>(null);
  const [rem, setRem] = useState<{ permite: boolean; horas: number } | null>(null);
  const [erroPag, setErroPag] = useState("");
  const editarPag = (v: typeof d) => { setErroPag(""); setD(v); };
  async function salvarPag() {
    if (!d) return;
    if (d.modo === "parcial" && !(d.pct >= 5 && d.pct <= 95)) { setErroPag("O sinal precisa ficar entre 5% e 95%."); return; }
    if (d.modo !== "nenhum" && !d.pix.trim()) { setErroPag("Informe a chave Pix para receber os pagamentos."); return; }
    setErroPag("");
    if (await salvarForn(app, p.id, { pag_modo: d.modo, pag_percentual: d.modo === "integral" ? 100 : d.modo === "parcial" ? d.pct : p.pag_percentual, pix: d.pix.trim() }, "Regra de pagamento salva.")) setD(null);
  }
  const o = (v: PagModo, t: string, sub: string) => <label className={d!.modo === v ? "on" : ""}><input type="radio" name="pg-modo" checked={d!.modo === v} onChange={() => editarPag({ ...d!, modo: v })} /><span><b>{t}</b><br /><span className="muted" style={{ fontSize: ".85rem" }}>{sub}</span></span></label>;
  const hs = [1, 2, 3, 6, 12, 24, 48, 72];
  return <>
    {d ? (
      <div className="card stack" style={{ maxWidth: 680 }}><h3>Editar confirmação e pagamento</h3>
        <div className="opts">{o("nenhum", "Confirmar na hora", "A reserva é confirmada assim que o cliente agenda. O pagamento é feito no local.")}
          {o("parcial", "Confirmar após sinal (pagamento parcial)", "O horário fica reservado e só é confirmado depois que o cliente paga uma parte do valor.")}
          {o("integral", "Confirmar após pagamento integral", "O cliente paga o valor total para confirmar o horário.")}</div>
        {d.modo === "parcial" && <label className="field" style={{ maxWidth: 220 }}><span>Percentual do sinal (%)</span><input type="number" min="5" max="95" step="5" value={d.pct} onChange={(e) => editarPag({ ...d, pct: Number(e.target.value) })} /></label>}
        {d.modo !== "nenhum" && <label className="field"><span>Chave Pix para receber</span><input value={d.pix} onChange={(e) => editarPag({ ...d, pix: e.target.value })} aria-invalid={!!erroPag && !d.pix.trim()} placeholder="CPF, CNPJ, e-mail, telefone ou chave aleatória" /></label>}
        {erroPag && <div className="errbox" role="alert">{erroPag}</div>}
        <div className="row"><button className="btn primary" onClick={salvarPag}>Salvar</button><button className="btn" onClick={() => editarPag(null)}>Cancelar</button></div>
      </div>
    ) : (
      <div className="card stack" style={{ maxWidth: 680 }}><div className="secthead"><h3>Confirmação e pagamento</h3><button className="btn sm" onClick={() => setD({ modo: p.pag_modo, pct: p.pag_percentual === 100 ? 30 : p.pag_percentual, pix: p.pix })}>Editar</button></div><Lock />
        <dl className="view"><dt>Regra</dt><dd>{pagTexto(p)}</dd>{p.pag_modo !== "nenhum" && <><dt>Chave Pix</dt><dd>{p.pix || <span className="muted">Não informada</span>}</dd></>}</dl>
        {p.pag_modo !== "nenhum" && <p className="muted" style={{ fontSize: ".85rem" }}>Enquanto o pagamento não é feito, o horário fica reservado e aparece como &quot;Aguardando pagamento&quot;. Você também pode confirmar manualmente um pagamento recebido por fora.</p>}
        <p className="muted" style={{ fontSize: ".82rem" }}>Nesta versão o pagamento é simulado. Na próxima etapa ele passa a ser feito por Pix, com confirmação automática.</p>
      </div>
    )}
    {rem ? (
      <div className="card stack" style={{ maxWidth: 680, marginTop: 16 }}><h3>Editar remarcação</h3>
        <div className="opts">
          <label className={rem.permite ? "on" : ""}><input type="radio" name="rm" checked={rem.permite} onChange={() => setRem({ ...rem, permite: true })} /><span><b>Permitir que o cliente remarque</b><br /><span className="muted" style={{ fontSize: ".85rem" }}>O cliente muda o dia ou o horário pelo app, dentro do prazo.</span></span></label>
          <label className={!rem.permite ? "on" : ""}><input type="radio" name="rm" checked={!rem.permite} onChange={() => setRem({ ...rem, permite: false })} /><span><b>Não permitir</b><br /><span className="muted" style={{ fontSize: ".85rem" }}>Só você remarca. O cliente pode falar com você pelo WhatsApp.</span></span></label></div>
        <label className="field" style={{ maxWidth: 320 }}><span>Prazo limite para remarcar</span><select value={rem.horas} onChange={(e) => setRem({ ...rem, horas: Number(e.target.value) })}>{hs.map((h) => <option key={h} value={h}>Até {h} {h === 1 ? "hora" : "horas"} antes do horário</option>)}</select></label>
        <div className="row"><button className="btn primary" onClick={async () => { if (await salvarForn(app, p.id, { rem_permite: rem.permite, rem_horas: rem.horas }, "Regra de remarcação salva.")) setRem(null); }}>Salvar</button><button className="btn" onClick={() => setRem(null)}>Cancelar</button></div>
      </div>
    ) : (
      <div className="card stack" style={{ maxWidth: 680, marginTop: 16 }}><div className="secthead"><h3>Remarcação pelo cliente</h3><button className="btn sm" onClick={() => setRem({ permite: p.rem_permite, horas: p.rem_horas })}>Editar</button></div><Lock />
        <dl className="view"><dt>Remarcar pelo app</dt><dd>{p.rem_permite ? "Permitido" : "Não permitido"}</dd>{p.rem_permite && <><dt>Prazo limite</dt><dd>Até {p.rem_horas} {p.rem_horas === 1 ? "hora" : "horas"} antes do horário</dd></>}</dl>
        <p className="muted" style={{ fontSize: ".82rem" }}>Você, como fornecedor, pode remarcar qualquer reserva a qualquer momento.</p>
      </div>
    )}
  </>;
}

function AbaFotos({ p }: { p: Fornecedor }) {
  const app = useApp();
  const cats = p.port_cats; const port = p.portfolio;
  const [upCat, setUpCat] = useState(cats[0] || "");
  const [nova, setNova] = useState(""); const [env, setEnv] = useState(false);
  const uid = app.uid!;
  const erroImg = (e: unknown) => app.toast(e instanceof Error && e.message === "imagem" ? "Não consegui abrir essa imagem. Tente um arquivo JPG ou PNG." : msgErro(e));

  async function trocar(campo: "foto" | "capa", fl: FileList | null) {
    const file = fl?.[0]; if (!file) return;
    setEnv(true);
    try { const url = await subirFoto(file, campo === "foto" ? 400 : 1400, uid); const antiga = p[campo]; if (await salvarForn(app, p.id, { [campo]: url }, "Foto atualizada.") && antiga) apagarFoto(antiga); }
    catch (e) { erroImg(e); } finally { setEnv(false); }
  }
  async function remover(campo: "foto" | "capa") { const antiga = p[campo]; if (await salvarForn(app, p.id, { [campo]: "" }, "Foto removida.") && antiga) apagarFoto(antiga); }
  async function adicionar(fl: FileList | null) {
    const files = [...(fl || [])].filter((f) => /^image\//.test(f.type)); if (!files.length) return;
    const livre = MAXPORT - port.length; setEnv(true);
    try {
      let ordem = port.reduce((m, x) => Math.max(m, x.ordem), 0);
      for (const f of files.slice(0, livre)) {
        const url = await subirFoto(f, 1000, uid);
        const { error } = await supa().from("portfolio").insert({ fornecedor_id: p.id, url, categoria: upCat, ordem: ++ordem }); if (error) throw error;
      }
      await app.recarregar();
      app.toast(files.length > livre ? `O portfólio aceita até ${MAXPORT} fotos.` : files.length > 1 ? files.length + " fotos adicionadas ao portfólio." : "Foto adicionada ao portfólio.");
    } catch (e) { erroImg(e); } finally { setEnv(false); }
  }
  async function apagar(id: string, url: string) {
    const { error } = await supa().from("portfolio").delete().eq("id", id);
    if (error) { app.toast(msgErro(error)); return; }
    apagarFoto(url); await app.recarregar(); app.toast("Foto removida do portfólio.");
  }
  async function mudarCat(id: string, categoria: string) { const { error } = await supa().from("portfolio").update({ categoria }).eq("id", id); if (error) app.toast(msgErro(error)); else await app.recarregar(); }
  async function criarCat() {
    const v = nova.trim(); if (!v) { app.toast("Digite o nome da categoria."); return; }
    if (cats.some((c) => c.toLowerCase() === v.toLowerCase())) { app.toast("Essa categoria já existe."); return; }
    if (await salvarForn(app, p.id, { port_cats: [...cats, v] }, `Categoria "${v}" criada.`)) { setUpCat(v); setNova(""); }
  }
  async function tirarCat(c: string) {
    await supa().from("portfolio").update({ categoria: "" }).eq("fornecedor_id", p.id).eq("categoria", c);
    if (upCat === c) setUpCat("");
    await salvarForn(app, p.id, { port_cats: cats.filter((x) => x !== c) }, `Categoria "${c}" removida. As fotos dela ficaram sem categoria.`);
  }
  const catSel = (val: string, on: (v: string) => void, label?: string) => <select value={val} onChange={(e) => on(e.target.value)} aria-label={label}><option value="">Sem categoria</option>{cats.map((c) => <option key={c}>{c}</option>)}</select>;

  return <>
    <div className="split" style={{ alignItems: "start" }}>
      <div className="card stack"><h3>Foto de perfil</h3><div className="row"><Avatar id={p.id} nome={p.nome} foto={p.foto} size={96} />
        <div className="stack" style={{ gap: 6 }}><label className={"btn" + (env ? " disabled" : "")}>Trocar foto<input type="file" accept="image/*" hidden onChange={(e) => { trocar("foto", e.target.files); e.target.value = ""; }} /></label>
          {p.foto && <button className="btn sm danger" onClick={() => remover("foto")}>Remover</button>}</div></div>
        <p className="muted" style={{ fontSize: ".82rem" }}>Use uma foto sua ou o logotipo do negócio. Ela também aparece no seu perfil de cliente.</p></div>
      <div className="card stack"><h3>Capa</h3><div className="cover" style={{ ...coverStyle(p), height: 120, margin: 0 }} />
        <div className="row"><label className={"btn" + (env ? " disabled" : "")}>Trocar capa<input type="file" accept="image/*" hidden onChange={(e) => { trocar("capa", e.target.files); e.target.value = ""; }} /></label>
          {p.capa && <button className="btn sm danger" onClick={() => remover("capa")}>Remover</button>}</div>
        <p className="muted" style={{ fontSize: ".82rem" }}>Uma imagem larga do seu espaço funciona melhor.</p></div>
    </div>
    <div className="card stack" style={{ marginTop: 16 }}><h3>Portfólio <span className="muted" style={{ fontWeight: 400 }}>({port.length} de {MAXPORT} fotos)</span></h3>
      <div className="stack" style={{ gap: 8 }}><span className="label">Categorias</span>
        <div className="row" style={{ gap: 6 }}>{cats.length ? cats.map((c) => <span key={c} className="chip cat">{c} · {port.filter((x) => x.categoria === c).length}<button className="chipx" onClick={() => tirarCat(c)} aria-label={`Remover categoria ${c}`}>✕</button></span>)
          : <span className="muted" style={{ fontSize: ".88rem" }}>Nenhuma categoria ainda. Crie categorias como &quot;Cortes&quot;, &quot;Antes e depois&quot; ou &quot;Eventos&quot;.</span>}</div>
        <div className="row" style={{ flexWrap: "nowrap", maxWidth: 420 }}><input placeholder="Nova categoria" value={nova} onChange={(e) => setNova(e.target.value)} /><button className="btn" onClick={criarCat}>Criar</button></div></div>
      <div className="row upbar"><label className="field" style={{ minWidth: 180 }}><span>Categoria das fotos novas</span>{catSel(upCat, setUpCat)}</label>
        <label className={"btn primary" + (port.length >= MAXPORT || env ? " disabled" : "")}>{env ? "Enviando…" : "+ Adicionar fotos"}<input type="file" accept="image/*" multiple hidden disabled={port.length >= MAXPORT} onChange={(e) => { adicionar(e.target.files); e.target.value = ""; }} /></label>
        <span className="muted" style={{ fontSize: ".82rem" }}>Você pode selecionar várias fotos de uma vez.</span></div>
      {port.length ? <div className="port">{port.map((x, i) => <div key={x.id} className="pitem"><img src={x.url} alt={`Foto ${i + 1} do portfólio`} />
        <button className="btn sm danger" onClick={() => apagar(x.id, x.url)} aria-label={`Remover foto ${i + 1}`}>✕</button>{catSel(x.categoria, (v) => mudarCat(x.id, v), `Categoria da foto ${i + 1}`)}</div>)}</div>
        : <div className="empty">Nenhuma foto ainda. Adicione fotos dos seus trabalhos, do antes e depois ou do seu espaço.</div>}
    </div>
  </>;
}

function AbaPerfil({ p }: { p: Fornecedor }) {
  const app = useApp(); const cidades = useCidades();
  const [d, setD] = useState<null | { nome: string; cat: string; tel: string; uf: string; cidade: string; end: string; maps: string; desc: string }>(null);
  const [geo, setGeo] = useState<{ lat: number; lng: number } | null>(null);
  const [msgLocal, setMsgLocal] = useState("");
  const set = (k: keyof NonNullable<typeof d>) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setD({ ...d!, [k]: e.target.value });

  function usarLocal() {
    const link = d!.maps.trim(); if (!link) { app.toast("Cole primeiro o link do Google Maps no campo."); return; }
    if (!MAPSRE.test(link)) { app.toast("Esse não parece um link do Google Maps."); return; }
    const r = lerLinkMaps(link, cidades);
    if (!r.endereco && !r.geo) { app.toast("Esse link curto não traz o endereço. Abra o link, copie o endereço completo da barra do navegador e cole de novo. Se salvar assim, o botão Como chegar usa o link."); return; }
    setD({ ...d!, end: r.endereco || d!.end, uf: r.uf || d!.uf, cidade: r.cidade || (r.uf ? "" : d!.cidade) });
    setGeo(r.geo || null);
    setMsgLocal("Local encontrado" + (r.endereco ? ": " + r.endereco + (r.cidade ? ", " + r.cidade + "/" + r.uf : "") : "") + (r.geo ? ". Ponto no mapa definido." : ".") + " Clique em Salvar para confirmar.");
  }
  async function salvar() {
    const x = d!; const nome = x.nome.trim(); if (!nome) { app.toast("Informe o nome do negócio."); return; }
    const ml = x.maps.trim(); if (ml && !MAPSRE.test(ml)) { app.toast("Cole um link do Google Maps (começa com https://maps.app.goo.gl ou https://www.google.com/maps)."); return; }
    if (!x.cidade) { app.toast("Escolha a cidade."); return; }
    const g = geo || (ml !== p.maps_link ? lerLinkMaps(ml, cidades).geo || null : p.geo_lat != null ? { lat: p.geo_lat, lng: p.geo_lng! } : null);
    if (await salvarForn(app, p.id, { nome, categoria: x.cat, telefone: x.tel, uf: x.uf, cidade: x.cidade, endereco: x.end, descricao: x.desc, maps_link: ml, geo_lat: g?.lat ?? null, geo_lng: g?.lng ?? null }, "Perfil salvo.")) { setD(null); setGeo(null); setMsgLocal(""); }
  }

  const main = d ? (
    <div className="card stack"><h3>Editar perfil</h3>
      <label className="field"><span>Nome do negócio</span><input value={d.nome} onChange={set("nome")} /></label>
      <div className="split"><label className="field"><span>Tipo de serviço</span><select value={d.cat} onChange={set("cat")}>{CATS.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className="field"><span>Telefone</span><input value={d.tel} onChange={set("tel")} /></label></div>
      <div className="split"><label className="field"><span>Estado</span><select value={d.uf} onChange={(e) => setD({ ...d, uf: e.target.value, cidade: "" })}>{Object.keys(UFN).map((u) => <option key={u} value={u}>{u} · {UFN[u]}</option>)}</select></label>
        <label className="field"><span>Cidade</span><select value={d.cidade} onChange={set("cidade")}><option value="">Escolha a cidade</option>{(cidades?.[d.uf] || []).map((c) => <option key={c}>{c}</option>)}</select></label></div>
      <label className="field"><span>Endereço de atendimento</span><input value={d.end} onChange={set("end")} /></label>
      <label className="field"><span>Link da localização no Google Maps</span><input type="url" value={d.maps} onChange={set("maps")} placeholder="https://maps.app.goo.gl/..." /></label>
      <div className="card stack" style={{ background: "var(--surface-2)", border: 0, padding: 12 }}><b>Localizar no Google</b>
        <ol className="muted" style={{ fontSize: ".84rem", margin: 0, paddingLeft: 18 }}><li>Clique em <b>Localizar no Google</b> e encontre seu negócio no mapa.</li><li>Copie o endereço da página do Google Maps (a barra de endereço do navegador) e cole no campo acima.</li><li>Clique em <b>Usar este local</b>. O endereço, a cidade e o ponto no mapa são preenchidos sozinhos.</li></ol>
        <div className="row"><a className="btn sm" href={buscaGoogle(d.nome, d.end, d.cidade, d.uf)} target="_blank" rel="noopener"><Ico svg={GLOGO} />Localizar no Google</a><button className="btn sm primary" onClick={usarLocal}>Usar este local</button></div>
        {msgLocal ? <p style={{ fontSize: ".84rem", color: "var(--ok)" }}>{msgLocal}</p> : p.geo_lat != null && <p className="muted" style={{ fontSize: ".84rem" }}>Ponto no mapa salvo: {p.geo_lat.toFixed(5)}, {p.geo_lng!.toFixed(5)}.</p>}
      </div>
      <label className="field"><span>Descrição</span><textarea value={d.desc} onChange={set("desc")} /></label>
      <div className="row"><button className="btn primary" onClick={salvar}>Salvar</button><button className="btn" onClick={() => { setD(null); setGeo(null); setMsgLocal(""); }}>Cancelar</button></div>
    </div>
  ) : (
    <div className="card stack"><div className="secthead"><h3>Perfil do negócio</h3><div className="row"><Link className="btn sm" href={`/f/${p.slug}`}>Ver minha página</Link>
      <button className="btn sm" onClick={() => setD({ nome: p.nome, cat: p.categoria, tel: p.telefone, uf: p.uf, cidade: p.cidade, end: p.endereco, maps: p.maps_link, desc: p.descricao })}>Editar</button></div></div><Lock />
      <dl className="view"><dt>Nome</dt><dd>{p.nome}</dd><dt>Tipo de serviço</dt><dd>{p.categoria}</dd><dt>Telefone</dt><dd><span className="row" style={{ gap: 8 }}>{p.telefone}<WaBtn tel={p.telefone} /></span></dd>
        <dt>Endereço</dt><dd>{p.endereco} · {p.cidade}/{p.uf}</dd>
        <dt>Google Maps</dt><dd>{p.maps_link ? <a href={p.maps_link} target="_blank" rel="noopener">Local marcado no mapa</a> : <span className="muted">Usando o endereço. Edite para colar o link do seu local.</span>}</dd>
        <dt>Endereço da página</dt><dd><Link href={`/f/${p.slug}`}>/f/{p.slug}</Link></dd>
        <dt>Descrição</dt><dd style={{ fontWeight: 400 }}>{p.descricao}</dd></dl>
    </div>
  );
  return <div className="split" style={{ alignItems: "start" }}>{main}<div className="stack"><GoogleEmpresaCard /><GoogleAgendaCard /><TemaCard tema={app.tema} setTema={app.setTema} /></div></div>;
}
