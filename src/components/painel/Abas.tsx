"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/App";
import { Estrelas } from "@/components/Estrelas";
import { Avatar, Carregando, GoogleAgendaCard, Ico, Lock, TemaCard, WaBtn } from "@/components/ui";
import { GLOGO } from "@/components/icones";
import { MARCA } from "@/config/marca";
import { useRecorte } from "@/components/Recorte";
import { apagarFoto, perfisPorIds, reservasDoFornecedor, rpc, subirFoto } from "@/lib/dados";
import { addDays, fmtBR, fmtDate, toHM, toMin, today } from "@/lib/datas";
import { brl, buscaGoogle, digits, fmtDur, initials, msgErro, precoTxt } from "@/lib/formato";
import { coverStyle, exigido, isPast, passoAgenda, passoAuto, lerLinkMaps, pagTexto, statusReal, vivo } from "@/lib/regras";
import { CATS, DIAS_LONG, MAPSRE, MAXPORT, ORDEM, UFN } from "@/lib/constantes";
import { useCidades } from "@/lib/cidades";
import { supa } from "@/lib/supabase/client";
import type { Fornecedor, Horarios, PagModo, Perfil, Reserva, Servico } from "@/lib/tipos";
import { PAGAMENTOS_ATIVOS } from "@/config/pagamentos";

/** abas de gestão que aparecem na página do profissional (quando é a página dele) */
export const ABAS_GESTAO: [string, string][] = ([["clientes", "Clientes"], ["servicos", "Serviços e preços"], ["agenda", "Dias e horários"], ["pagamento", "Regras e pagamento"], ["fotos", "Portfólio"], ["perfil", "Perfil e Google"]] as [string, string][])
  .filter(([k]) => PAGAMENTOS_ATIVOS || k !== "pagamento");

/** carrega as reservas (usadas por Clientes e Dias e horários) e mostra a aba pedida */
export function AbaGestao({ p, aba, novo }: { p: Fornecedor; aba: string; novo: boolean }) {
  const app = useApp();
  const [rs, setRs] = useState<Reserva[] | null>(null);
  const [clis, setClis] = useState<Record<string, Perfil>>({});
  const [vinc, setVinc] = useState<string[]>([]);
  const [rem, setRem] = useState<Removido[]>([]);
  useEffect(() => {
    (async () => {
      try {
        const r = await reservasDoFornecedor(p.id);
        const { data: v } = await supa().from("vinculos").select("cliente_id").eq("fornecedor_id", p.id);
        const vs = (v || []).map((x: { cliente_id: string }) => x.cliente_id);
        const { data: rm } = await supa().from("clientes_removidos").select("chave, nome, voltou").eq("fornecedor_id", p.id);
        setClis(await perfisPorIds([...r.map((x) => x.cliente_id || ""), ...vs])); setVinc(vs); setRem((rm || []) as Removido[]); setRs(r);
      }
      catch (e) { app.toast(msgErro(e)); setRs([]); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.id, app.versao]);
  if (aba === "servicos") return <AbaServicos p={p} novo={novo} />;
  if (aba === "pagamento" && PAGAMENTOS_ATIVOS) return <AbaPagamento p={p} />;
  if (aba === "fotos") return <AbaFotos p={p} />;
  if (!rs) return <Carregando />;
  if (aba === "perfil") return <AbaPerfil p={p} rs={rs} />;
  if (aba === "agenda") return <AbaHorarios p={p} rs={rs} />;
  return <AbaClientes p={p} rs={rs} clis={clis} vinc={vinc} rem={rem} setRem={setRem} />;
}

type Removido = { chave: string; nome: string; voltou: boolean };

/** adiciona à lista um cliente que já tem conta no site, pelo CPF */
function AddCpf() {
  const app = useApp(); const [cpf, setCpf] = useState(""); const [env, setEnv] = useState(false);
  async function ok(e: React.FormEvent) {
    e.preventDefault(); if (env) return;
    if (![11, 14].includes(digits(cpf).length)) { app.toast("Digite o CPF completo."); return; }
    setEnv(true);
    try { const r = await rpc<{ nome: string }>("adicionar_cliente_cpf", { p_cpf: cpf }); setCpf(""); await app.recarregar(); app.toast(`${r.nome} entrou na sua lista de clientes.`); }
    catch (er) { app.toast(msgErro(er)); } finally { setEnv(false); }
  }
  return <form className="addcpf" onSubmit={ok}>
    <input inputMode="numeric" aria-label="CPF do cliente" placeholder="Adicionar cliente pelo CPF" value={cpf} onChange={(e) => setCpf(e.target.value)} maxLength={18} />
    <button className="btn sm primary" disabled={env}>{env ? "Buscando…" : "Adicionar"}</button></form>;
}

type LinhaCli = { key: string; c?: Perfil; nome: string; tel: string; feitos: number; gasto: number; ultimo: string | null; proximo: Reserva | null };
function AbaClientes({ p, rs, clis, vinc, rem, setRem }: { p: Fornecedor; rs: Reserva[]; clis: Record<string, Perfil>; vinc: string[]; rem: Removido[]; setRem: (r: Removido[]) => void }) {
  const app = useApp(); const [q, setQ] = useState(""); const [conf, setConf] = useState<string | null>(null);
  const fora = new Set(rem.map((x) => x.chave));
  async function excluir(r: LinhaCli) {
    const { error } = await supa().from("clientes_removidos").upsert({ fornecedor_id: p.id, chave: r.key, nome: r.nome, voltou: false });
    if (error) { app.toast(msgErro(error)); return; }
    setRem([...rem.filter((x) => x.chave !== r.key), { chave: r.key, nome: r.nome, voltou: false }]); setConf(null);
  }
  async function decidir(x: Removido, volta: boolean) {
    const q = supa().from("clientes_removidos");
    const { error } = volta ? await q.delete().eq("fornecedor_id", p.id).eq("chave", x.chave) : await q.update({ voltou: false }).eq("fornecedor_id", p.id).eq("chave", x.chave);
    if (error) { app.toast(msgErro(error)); return; }
    setRem(volta ? rem.filter((y) => y.chave !== x.chave) : rem.map((y) => (y.chave === x.chave ? { ...y, voltou: false } : y)));
  }
  const voltaram = rem.filter((x) => x.voltou);
  const map: Record<string, LinhaCli> = {};
  // quem marcou "Sou cliente" aparece mesmo sem agendamento
  vinc.forEach((id) => { const c = clis[id]; if (c) map["c:" + id] = { key: "c:" + id, c, nome: c.nome, tel: c.telefone, feitos: 0, gasto: 0, ultimo: null, proximo: null }; });
  rs.forEach((b) => {
    const c = b.cliente_id ? clis[b.cliente_id] : undefined;
    const key = b.cliente_id ? "c:" + b.cliente_id : "a:" + (digits(b.avulso_tel) || String(b.avulso_nome).toLowerCase());
    const r = map[key] || (map[key] = { key, c, nome: c?.nome || b.avulso_nome || "Cliente", tel: c?.telefone || b.avulso_tel || "", feitos: 0, gasto: 0, ultimo: null, proximo: null });
    const st = statusReal(b); if (st === "cancelada" || st === "expirada") return;
    if (isPast(b)) { r.feitos++; r.gasto += Number(b.preco); if (!r.ultimo || b.data > r.ultimo) r.ultimo = b.data; }
    else if (!r.proximo || b.data + b.hora < r.proximo.data + r.proximo.hora) r.proximo = b;
  });
  const all = Object.values(map).filter((r) => !fora.has(r.key)).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const qq = q.trim().toLowerCase();
  const list = qq ? all.filter((r) => r.nome.toLowerCase().includes(qq) || digits(r.tel).includes(digits(qq) || "#")) : all;
  return <>
    <div className="secthead" style={{ marginBottom: 12 }}><h2>Meus clientes <span className="muted" style={{ fontWeight: 400, fontSize: "1rem" }}>({all.length})</span></h2>
      <input type="search" placeholder="Buscar por nome ou telefone" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 280 }} /></div>
    <AddCpf />
    {voltaram.map((x) => <div key={x.chave} className="card voltou">
      <span><b>{map[x.chave]?.nome || x.nome || "Um cliente"}</b> que você tirou da lista agendou de novo. Quer colocar de volta na sua lista de clientes?</span>
      <div className="row" style={{ gap: 6 }}><button className="btn sm primary" onClick={() => decidir(x, true)}>Voltar para a lista</button><button className="btn sm" onClick={() => decidir(x, false)}>Manter fora</button></div>
    </div>)}
    {list.length ? <div className="clist">{list.map((r) => (
      <details key={r.key} className="card cbar">
        <summary>
          <svg className="chev" width="12" height="12" viewBox="0 0 14 14" aria-hidden="true"><path d="M5 3l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          {r.c ? <Avatar id={r.c.id} nome={r.c.nome} foto={r.c.foto} size={32} round /> : <div className="avatar round" style={{ background: "var(--surface-2)", color: "var(--muted)", width: 32, height: 32, fontSize: 12 }}>{initials(r.nome)}</div>}
          <b className="cnome">{r.nome}{r.c?.nota_cliente && <> <Estrelas media={r.c.nota_cliente.media} qtd={r.c.nota_cliente.qtd} size={12} curto semNada /></>}</b>
          <button className="btn sm primary" onClick={(e) => { e.preventDefault(); app.agendar(r.c ? { fornecedorId: p.id, clienteId: r.c.id } : { fornecedorId: p.id, avulso: { nome: r.nome, telefone: r.tel } }); }}>Agendar</button>
        </summary>
        <div className="cdet">
          <div className="muted" style={{ fontSize: ".85rem" }}>{!r.c && <span className="chip" style={{ marginRight: 6 }}>Sem cadastro</span>}{[r.c?.profissao, r.tel, r.c?.cidade ? r.c.cidade + "/" + r.c.uf : ""].filter(Boolean).join(" · ")}</div>
          <div className="cstats"><span><small>Atendimentos</small><b>{r.feitos}</b></span><span><small>Último</small><b>{r.ultimo ? fmtBR(r.ultimo) : "—"}</b></span>
            <span><small>Próximo</small><b>{r.proximo ? fmtDate(r.proximo.data) + ", " + r.proximo.hora : "—"}</b></span><span><small>Total gasto</small><b className="price">{brl(r.gasto)}</b></span></div>
          <div className="row" style={{ gap: 6 }}><WaBtn tel={r.tel} msg={`Olá, ${r.nome.split(" ")[0]}! Aqui é ${p.nome}.`} />
            {conf === r.key ? <><span className="muted" style={{ fontSize: ".85rem" }}>Tirar da lista? O histórico continua na agenda.</span>
              <button className="btn sm danger" onClick={() => excluir(r)}>Sim, excluir</button><button className="btn sm" onClick={() => setConf(null)}>Não</button></>
              : <button className="btn sm danger" onClick={() => setConf(r.key)}>Excluir cliente</button>}</div>
        </div>
      </details>))}</div>
      : <div className="empty">{qq ? "Nenhum cliente encontrado com essa busca." : "Seus clientes aparecem aqui assim que fizerem o primeiro agendamento."}</div>}
  </>;
}

function AbaServicos({ p, novo }: { p: Fornecedor; novo: boolean }) {
  const app = useApp(); const router = useRouter();
  const [draft, setDraft] = useState<Servico[] | null>(null);
  /** janela de novo serviço: "salvar" grava direto; "lista" só junta na lista que está sendo editada */
  const [janela, setJanela] = useState<"salvar" | "lista" | null>(novo ? "salvar" : null);
  const mover = (i: number, d: number) => { const l = draft!.slice(); const j = i + d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; setDraft(l); };
  const [env, setEnv] = useState(false);
  useEffect(() => { if (novo) router.replace(`/f/${p.slug}?aba=servicos`, { scroll: false }); }, [novo, router]);
  const upd = (id: string, k: keyof Servico, v: string | number | boolean) => setDraft(draft!.map((s) => (s.id === id ? { ...s, [k]: k === "nome" || k === "descricao" || k === "a_combinar" || k === "dur_a_combinar" ? v : Number(v) || 0 } : s)));
  const durH = (s: Servico) => Math.floor(s.duracao / 60), durM = (s: Servico) => s.duracao % 60;

  async function reordenar(l: Servico[]) {
    const { error } = await supa().from("servicos").upsert(l.map((s, i) => ({ id: s.id, fornecedor_id: p.id, nome: s.nome, descricao: s.descricao || "", duracao: s.duracao, preco: s.preco, a_combinar: s.a_combinar, dur_a_combinar: s.dur_a_combinar, ordem: i })));
    if (error) { app.toast(msgErro(error)); return; }
    await app.recarregar(); app.toast("Ordem salva.");
  }

  async function salvar() {
    if (!draft) return;
    const erro = conferirServicos(draft); if (erro) { app.toast(erro); return; }
    setEnv(true);
    try {
      const fora = p.servicos.filter((s) => !draft.find((d) => d.id === s.id)).map((s) => s.id);
      if (fora.length) { const { error } = await supa().from("servicos").delete().in("id", fora); if (error) throw error; }
      if (draft.length) {
        const { error } = await supa().from("servicos").upsert(draft.map((s, i) => ({ id: s.id, fornecedor_id: p.id, nome: s.nome.trim(), descricao: (s.descricao || "").trim(), duracao: s.duracao, preco: s.a_combinar ? 0 : s.preco, a_combinar: s.a_combinar, dur_a_combinar: s.dur_a_combinar, ordem: i })));
        if (error) throw error;
      }
      setDraft(null); await app.recarregar(); app.toast("Serviços salvos.");
    } catch (e) { app.toast(msgErro(e)); } finally { setEnv(false); }
  }

  if (draft) return (
    <div className="card stack"><div className="secthead"><h3>Editando serviços</h3></div>
      <div className="tablewrap"><table className="svcs edit"><thead><tr><th>Serviço</th><th style={{ width: 190 }}>Duração</th><th style={{ width: 170 }}>Preço (R$)</th><th style={{ width: 120 }}>Ordem</th></tr></thead><tbody>
        {draft.map((s, i) => <tr key={s.id}>
          <td><input aria-label="Nome do serviço" data-svc={s.id} placeholder="Nome do serviço" value={s.nome} onChange={(e) => upd(s.id, "nome", e.target.value)} />
            <textarea aria-label="Descrição do serviço" className="svcdesc" rows={2} maxLength={300} placeholder="Descrição (opcional): o que está incluso, observações…" value={s.descricao || ""} onChange={(e) => upd(s.id, "descricao", e.target.value)} /></td>
          <td><div className="row" style={{ flexWrap: "nowrap", gap: 4 }}>
            <select aria-label="Horas" value={durH(s)} onChange={(e) => upd(s.id, "duracao", Number(e.target.value) * 60 + durM(s))}>{Array.from({ length: 13 }, (_, h) => <option key={h} value={h}>{h}h</option>)}</select>
            <select aria-label="Minutos" value={durM(s)} onChange={(e) => upd(s.id, "duracao", durH(s) * 60 + Number(e.target.value))}>{[0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55].map((m) => <option key={m} value={m}>{m}min</option>)}</select></div>
            <label className="row" style={{ gap: 6, flexWrap: "nowrap", fontSize: ".85rem", marginTop: 4 }}><input type="checkbox" checked={s.dur_a_combinar} onChange={(e) => upd(s.id, "dur_a_combinar", e.target.checked)} />A combinar</label>
            {s.dur_a_combinar && <span className="muted" style={{ fontSize: ".75rem" }}>O tempo acima fica reservado na agenda.</span>}</td>
          <td><div className="stack" style={{ gap: 4 }}>
            {!s.a_combinar && <input type="number" min="0" step="0.01" aria-label="Preço" value={s.preco} onChange={(e) => upd(s.id, "preco", e.target.value)} />}
            <label className="row" style={{ gap: 6, flexWrap: "nowrap", fontSize: ".85rem" }}><input type="checkbox" checked={s.a_combinar} onChange={(e) => upd(s.id, "a_combinar", e.target.checked)} />A combinar</label></div></td>
          <td><div className="svcord">
            <button className="btn sm" aria-label="Subir" title="Subir" disabled={i === 0} onClick={() => mover(i, -1)}>↑</button>
            <button className="btn sm" aria-label="Descer" title="Descer" disabled={i === draft.length - 1} onClick={() => mover(i, 1)}>↓</button>
            <button className="btn sm danger" aria-label="Remover" title="Remover" onClick={() => setDraft(draft.filter((x) => x.id !== s.id))}>✕</button></div></td></tr>)}
      </tbody></table></div>
      <p className="muted" style={{ fontSize: ".85rem", margin: 0 }}>Use as setas ↑ ↓ para escolher a ordem em que os serviços aparecem na sua página.</p>
      <div className="row"><button className="btn" onClick={() => setJanela("lista")}>+ Adicionar serviço</button></div>
      <div className="row"><button className="btn primary" onClick={salvar} disabled={env}>{env ? "Salvando…" : "Salvar serviços"}</button><button className="btn" onClick={() => setDraft(null)}>Cancelar</button></div>
      {janela && <NovoServico p={p} fechar={() => setJanela(null)} pronto={async (n) => { setDraft([...draft, n]); setJanela(null); }} />}
    </div>
  );
  return (
    <div className="card stack"><div className="secthead"><h3>Serviços e preços</h3>
      <div className="row"><button className="btn sm primary" onClick={() => setJanela("salvar")}>+ Adicionar serviço</button><button className="btn sm" onClick={() => setDraft(p.servicos.map((s) => ({ ...s })))}>Editar serviços</button></div></div>
      {!p.servicos.length ? <div className="empty">Nenhum serviço cadastrado ainda. Clique em <b>+ Adicionar serviço</b> para criar o primeiro, com nome, duração e preço (ou preço a combinar).</div> : (
        <>{p.servicos.length > 1 && <p className="muted" style={{ fontSize: ".85rem", margin: 0 }}>Segure em <b>⠿</b> e arraste para mudar a ordem em que os serviços aparecem.</p>}
        <Arrastavel itens={p.servicos} aoSoltar={reordenar} render={(s, alca) => (
          <div className="svcbloco">{alca}
            <div className="svcb-nome"><b>{s.nome}</b>{s.descricao && <div className="muted svcd">{s.descricao}</div>}</div>
            <div className="svcb-info"><span>{s.dur_a_combinar ? <>A combinar <span className="muted">(reserva {fmtDur(s.duracao)})</span></> : fmtDur(s.duracao)}</span>
              <b className="price">{precoTxt(s)}</b>
              {p.pag_modo !== "nenhum" && <small className="muted">Antecipado: {s.a_combinar || s.dur_a_combinar ? "nada" : brl(exigido(p, s.preco))}</small>}</div>
          </div>)} /></>)}
      {janela && <NovoServico p={p} fechar={() => setJanela(null)} pronto={async (n) => {
        const { error } = await supa().from("servicos").insert({ id: n.id, fornecedor_id: p.id, nome: n.nome, descricao: n.descricao, duracao: n.duracao, preco: n.a_combinar ? 0 : n.preco, a_combinar: n.a_combinar, dur_a_combinar: n.dur_a_combinar, ordem: p.servicos.length });
        if (error) { app.toast(msgErro(error)); return; }
        setJanela(null); await app.recarregar(); app.toast("Serviço adicionado.");
      }} />}
    </div>
  );
}

/** lista de blocos que podem ser arrastados (dedo ou mouse) pela alça ⠿ */
function Arrastavel<T extends { id: string }>({ itens, aoSoltar, render }: { itens: T[]; aoSoltar: (l: T[]) => void; render: (x: T, alca: React.ReactNode) => React.ReactNode }) {
  const [ordem, setOrdem] = useState<T[]>(itens);
  const [arr, setArr] = useState<string | null>(null);
  const refs = useRef<Record<string, HTMLDivElement | null>>({});
  useEffect(() => { if (!arr) setOrdem(itens); }, [itens, arr]);
  const mover = (y: number) => {
    if (!arr) return;
    const outros = ordem.filter((x) => x.id !== arr);
    let pos = 0;
    outros.forEach((x) => { const r = refs.current[x.id]?.getBoundingClientRect(); if (r && y > r.top + r.height / 2) pos++; });
    const eu = ordem.find((x) => x.id === arr)!;
    const nova = [...outros.slice(0, pos), eu, ...outros.slice(pos)];
    if (nova.some((x, i) => x.id !== ordem[i].id)) setOrdem(nova);
  };
  const soltar = () => {
    if (!arr) return; setArr(null);
    if (ordem.some((x, i) => x.id !== itens[i]?.id)) aoSoltar(ordem);
  };
  return <div className="arrlista">{ordem.map((x) => (
    <div key={x.id} ref={(el) => { refs.current[x.id] = el; }} className={"arritem" + (arr === x.id ? " arrastando" : "")}>
      {render(x, itens.length > 1 ? <span className="alca" role="button" aria-label="Arrastar para mudar a ordem" title="Arrastar"
        onPointerDown={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); setArr(x.id); }}
        onPointerMove={(e) => mover(e.clientY)} onPointerUp={soltar} onPointerCancel={soltar}>⠿</span> : null)}
    </div>))}</div>;
}

function conferirServicos(l: Servico[]): string {
  if (l.some((s) => !s.nome.trim())) return "Dê um nome para cada serviço.";
  if (l.some((s) => s.duracao < 5)) return "Informe a duração de cada serviço.";
  if (l.some((s) => s.duracao > 720)) return "A duração máxima é de 12 horas.";
  return "";
}

/** janela com os campos de um serviço novo */
function NovoServico({ p, fechar, pronto }: { p: Fornecedor; fechar: () => void; pronto: (s: Servico) => Promise<void> }) {
  const app = useApp();
  const [s, setS] = useState<Servico>({ id: crypto.randomUUID(), fornecedor_id: p.id, nome: "", descricao: "", duracao: 60, preco: 0, a_combinar: false, dur_a_combinar: false, ordem: 0 });
  const [env, setEnv] = useState(false);
  const h = Math.floor(s.duracao / 60), m = s.duracao % 60;
  async function ok() {
    const n = { ...s, nome: s.nome.trim(), descricao: (s.descricao || "").trim() };
    const erro = conferirServicos([n]); if (erro) { app.toast(erro); return; }
    setEnv(true); try { await pronto(n); } finally { setEnv(false); }
  }
  return (
    <div className="overlay" onClick={(e) => { if (e.target === e.currentTarget) fechar(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="nsTit">
        <h2 id="nsTit" style={{ fontSize: "1.3rem" }}>Novo serviço</h2>
        <label className="field"><span>Nome do serviço</span><input autoFocus value={s.nome} onChange={(e) => setS({ ...s, nome: e.target.value })} placeholder="Ex.: Corte masculino" /></label>
        <label className="field"><span>Descrição (opcional)</span><textarea rows={3} maxLength={300} value={s.descricao || ""} onChange={(e) => setS({ ...s, descricao: e.target.value })} placeholder="O que está incluso, observações…" /></label>
        <div className="field"><span>Duração</span>
          <div className="row" style={{ flexWrap: "nowrap", gap: 6 }}>
            <select aria-label="Horas" value={h} onChange={(e) => setS({ ...s, duracao: Number(e.target.value) * 60 + m })}>{Array.from({ length: 13 }, (_, x) => <option key={x} value={x}>{x}h</option>)}</select>
            <select aria-label="Minutos" value={m} onChange={(e) => setS({ ...s, duracao: h * 60 + Number(e.target.value) })}>{[0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55].map((x) => <option key={x} value={x}>{x}min</option>)}</select></div>
          <label className="row" style={{ gap: 6, flexWrap: "nowrap", fontSize: ".9rem" }}><input type="checkbox" checked={s.dur_a_combinar} onChange={(e) => setS({ ...s, dur_a_combinar: e.target.checked })} />Duração a combinar</label>
          {s.dur_a_combinar && <span className="muted" style={{ fontSize: ".8rem" }}>O tempo acima fica reservado na agenda.</span>}</div>
        <div className="field"><span>Preço (R$)</span>
          {!s.a_combinar && <input type="number" min="0" step="0.01" inputMode="decimal" value={s.preco || ""} placeholder="0,00" onChange={(e) => setS({ ...s, preco: Number(e.target.value) || 0 })} />}
          <label className="row" style={{ gap: 6, flexWrap: "nowrap", fontSize: ".9rem" }}><input type="checkbox" checked={s.a_combinar} onChange={(e) => setS({ ...s, a_combinar: e.target.checked })} />Preço a combinar</label></div>
        <div className="row"><button className="btn primary" onClick={ok} disabled={env}>{env ? "Salvando…" : "Adicionar serviço"}</button><button className="btn" onClick={fechar}>Cancelar</button></div>
      </div>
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
  /** bloqueio: dia inteiro ou só um horário */
  const [blTipo, setBlTipo] = useState<"dia" | "hora">("dia"); const [blDe, setBlDe] = useState("12:00"); const [blAte, setBlAte] = useState("13:00");
  const times: string[] = []; for (let m = 300; m <= 1410; m += 30) times.push(toHM(m));
  const blk = p.bloqueios.slice().sort().filter((d) => d >= today());
  const blkH = (p.bloqueios_h || []).filter((b) => b.data >= today()).sort((a, b) => (a.data + a.de).localeCompare(b.data + b.de));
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
    if (blTipo === "hora") {
      if (toMin(blAte) <= toMin(blDe)) { app.toast("O fim do bloqueio precisa ser depois do início."); return; }
      const n = rs.filter((b) => b.data === bl && vivo(b) && toMin(b.hora) < toMin(blAte) && toMin(b.hora) + b.duracao > toMin(blDe)).length;
      const novo = [...(p.bloqueios_h || []).filter((b) => b.data >= today()), { data: bl, de: blDe, ate: blAte }];
      if (await salvarForn(app, p.id, { bloqueios_h: novo }, `${fmtDate(bl)}, das ${blDe} às ${blAte}, bloqueado.` + (n ? ` Atenção: ${n} ${n === 1 ? "reserva continua marcada" : "reservas continuam marcadas"} nesse horário, remarque ou cancele.` : ""))) setBl("");
      return;
    }
    const n = rs.filter((b) => b.data === bl && vivo(b)).length;
    if (await salvarForn(app, p.id, { bloqueios: [...new Set([...p.bloqueios, bl])] }, fmtDate(bl) + " bloqueado. Os horários livres desse dia foram retirados." + (n ? ` Atenção: ${n} ${n === 1 ? "reserva continua marcada" : "reservas continuam marcadas"}, remarque ou cancele.` : ""))) setBl("");
  }
  const opt = (blank?: string) => <>{blank && <option value="">{blank}</option>}{times.map((t) => <option key={t}>{t}</option>)}</>;

  return <div className="stack">
    <IntervaloCard p={p} />
    <RemarcacaoCard p={p} />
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
          <span className="muted" style={{ fontSize: ".85rem" }}>Os horários livres saem a cada {fmtDur(passoAgenda(p))}, descontando a pausa e as reservas já feitas.</span></div>
      </div>
    )}
    <div className="card stack"><h3>Bloquear horários</h3>
      <p className="muted" style={{ fontSize: ".88rem" }}>Bloqueie um dia inteiro ou só alguns horários. O que estiver bloqueado deixa de aparecer como livre na busca, na sua página e no calendário de agendamento.</p>
      <div className="seg" style={{ maxWidth: 420 }}>
        <label className={blTipo === "dia" ? "on" : ""}><input type="radio" name="bl-tipo" checked={blTipo === "dia"} onChange={() => setBlTipo("dia")} />Dia inteiro</label>
        <label className={blTipo === "hora" ? "on" : ""}><input type="radio" name="bl-tipo" checked={blTipo === "hora"} onChange={() => setBlTipo("hora")} />Só alguns horários</label>
      </div>
      <div className="row blrow" style={{ maxWidth: 520 }}><input type="date" aria-label="Dia" min={today()} value={bl} onChange={(e) => setBl(e.target.value)} />
        {blTipo === "hora" && <><label className="row" style={{ gap: 6, flexWrap: "nowrap" }}>das<select aria-label="Das" value={blDe} onChange={(e) => setBlDe(e.target.value)}>{opt()}</select></label>
          <label className="row" style={{ gap: 6, flexWrap: "nowrap" }}>às<select aria-label="Às" value={blAte} onChange={(e) => setBlAte(e.target.value)}>{opt()}</select></label></>}
        <button className="btn" onClick={bloquear}>{blTipo === "dia" ? "Bloquear dia" : "Bloquear horário"}</button></div>
      {blkH.length > 0 && <div className="stack" style={{ gap: 6, maxWidth: 420 }}>{blkH.map((b, i) => (
        <div key={b.data + b.de + i} className="row" style={{ justifyContent: "space-between" }}><span>{fmtDate(b.data)}, {b.de} – {b.ate}</span>
          <button className="btn sm" onClick={() => salvarForn(app, p.id, { bloqueios_h: (p.bloqueios_h || []).filter((x) => !(x.data === b.data && x.de === b.de && x.ate === b.ate)) }, "Horário liberado.")}>Liberar</button></div>))}</div>}
      {blk.length ? <div className="stack" style={{ gap: 6, maxWidth: 420 }}>{blk.map((d) => { const n = rs.filter((b) => b.data === d && vivo(b)).length; return (
        <div key={d} className="row" style={{ justifyContent: "space-between" }}><span>{fmtDate(d)}{n > 0 && <> <span className="chip warn">{n} {n === 1 ? "reserva" : "reservas"} neste dia</span></>}</span>
          <button className="btn sm" onClick={() => salvarForn(app, p.id, { bloqueios: p.bloqueios.filter((x) => x !== d) }, "Dia liberado.")}>Liberar</button></div>); })}</div>
        : !blkH.length && <p className="muted">Nada bloqueado. Use para feriados, férias ou compromissos.</p>}
    </div>
  </div>;
}

function RemarcacaoCard({ p }: { p: Fornecedor }) {
  const app = useApp();
  const [rem, setRem] = useState<{ permite: boolean; horas: number } | null>(null);
  const hs = [1, 2, 3, 6, 12, 24, 48, 72];
  return <>
    {rem ? (
      <div className="card stack"><h3>Editar remarcação</h3>
        <div className="opts">
          <label className={rem.permite ? "on" : ""}><input type="radio" name="rm" checked={rem.permite} onChange={() => setRem({ ...rem, permite: true })} /><span><b>Permitir que o cliente remarque</b><br /><span className="muted" style={{ fontSize: ".85rem" }}>O cliente muda o dia ou o horário pelo app, dentro do prazo.</span></span></label>
          <label className={!rem.permite ? "on" : ""}><input type="radio" name="rm" checked={!rem.permite} onChange={() => setRem({ ...rem, permite: false })} /><span><b>Não permitir</b><br /><span className="muted" style={{ fontSize: ".85rem" }}>Só você remarca. O cliente pode falar com você pelo WhatsApp.</span></span></label></div>
        <label className="field" style={{ maxWidth: 320 }}><span>Prazo limite para remarcar</span><select value={rem.horas} onChange={(e) => setRem({ ...rem, horas: Number(e.target.value) })}>{hs.map((h) => <option key={h} value={h}>Até {h} {h === 1 ? "hora" : "horas"} antes do horário</option>)}</select></label>
        <div className="row"><button className="btn primary" onClick={async () => { if (await salvarForn(app, p.id, { rem_permite: rem.permite, rem_horas: rem.horas }, "Regra de remarcação salva.")) setRem(null); }}>Salvar</button><button className="btn" onClick={() => setRem(null)}>Cancelar</button></div>
      </div>
    ) : (
      <div className="card stack"><div className="secthead"><h3>Remarcação pelo cliente</h3><button className="btn sm" onClick={() => setRem({ permite: p.rem_permite, horas: p.rem_horas })}>Editar</button></div><Lock />
        <dl className="view"><dt>Remarcar pelo app</dt><dd>{p.rem_permite ? "Permitido" : "Não permitido"}</dd>{p.rem_permite && <><dt>Prazo limite</dt><dd>Até {p.rem_horas} {p.rem_horas === 1 ? "hora" : "horas"} antes do horário</dd></>}</dl>
        <p className="muted" style={{ fontSize: ".82rem" }}>Você, como profissional, pode remarcar qualquer reserva a qualquer momento.</p>
      </div>
    )}
  </>;
}

function IntervaloCard({ p }: { p: Fornecedor }) {
  const app = useApp();
  const mais = p.servicos.length ? p.servicos.reduce((a, b) => (b.duracao < a.duracao ? b : a)) : null;
  const passo = passoAgenda(p), auto = passoAuto(p), ehAuto = p.intervalo_auto !== false;
  const [ed, setEd] = useState<{ online: boolean; auto: boolean; min: number } | null>(null);
  const [env, setEnv] = useState(false);
  async function salvar() {
    if (!ed) return;
    if (!ed.auto && (ed.min < 5 || ed.min > 720)) { app.toast("Escolha um tempo entre 5 minutos e 12 horas."); return; }
    setEnv(true);
    const campos: Partial<Fornecedor> = { agenda_online: ed.online, ...(ed.auto ? { intervalo_auto: true } : { intervalo_auto: false, intervalo: ed.min }) };
    const ok = await salvarForn(app, p.id, campos, ed.online ? "Agendamento salvo. Os clientes podem agendar pelo site." : "Agendamento salvo. Os clientes vão ser levados para o seu WhatsApp.");
    setEnv(false); if (ok) setEd(null);
  }
  const ex = (x: number) => <>Ex.: com horários a cada {fmtDur(x)}, o cliente vê 08:00, {toHM(480 + x)}, {toHM(480 + 2 * x)}…</>;
  if (ed) { const h = Math.floor(ed.min / 60), m = ed.min % 60; return (
    <div className="card stack"><div className="secthead"><h3>Editar agendamento</h3></div>
      <div className="opts">
        <label className={ed.online ? "on" : ""}><input type="radio" name="ag-online" checked={ed.online} onChange={() => setEd({ ...ed, online: true })} /><span><b>Clientes agendam on-line</b><br /><span className="muted" style={{ fontSize: ".85rem" }}>O cliente escolhe o dia e o horário pelo site.</span></span></label>
        <label className={!ed.online ? "on" : ""}><input type="radio" name="ag-online" checked={!ed.online} onChange={() => setEd({ ...ed, online: false })} /><span><b>Só pelo WhatsApp</b><br /><span className="muted" style={{ fontSize: ".85rem" }}>Quando o cliente tocar em agendar, ele vê um aviso e vai para a conversa com você no WhatsApp. Você continua marcando os horários na sua agenda.</span></span></label>
      </div>
      <div className="field"><span>Mostrar horários a cada</span>
        <label className="row" style={{ gap: 6, flexWrap: "nowrap" }}><input type="radio" name="int-modo" checked={ed.auto} onChange={() => setEd({ ...ed, auto: true })} />Igual ao serviço mais rápido ({fmtDur(auto)}{mais ? `, ${mais.nome}` : ""})</label>
        <label className="row" style={{ gap: 6, flexWrap: "nowrap" }}><input type="radio" name="int-modo" checked={!ed.auto} onChange={() => setEd({ ...ed, auto: false })} />Escolher outro tempo</label>
        {!ed.auto && <div className="row" style={{ flexWrap: "nowrap", gap: 6, maxWidth: 260 }}>
          <select aria-label="Horas" value={h} onChange={(e) => setEd({ ...ed, min: Number(e.target.value) * 60 + m })}>{Array.from({ length: 13 }, (_, x) => <option key={x} value={x}>{x}h</option>)}</select>
          <select aria-label="Minutos" value={m} onChange={(e) => setEd({ ...ed, min: h * 60 + Number(e.target.value) })}>{[0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55].map((x) => <option key={x} value={x}>{x}min</option>)}</select></div>}</div>
      <p className="muted" style={{ fontSize: ".82rem", margin: 0 }}>{ex(ed.auto ? auto : Math.max(5, ed.min))}</p>
      <div className="row"><button className="btn primary" onClick={salvar} disabled={env}>{env ? "Salvando…" : "Salvar"}</button><button className="btn" onClick={() => setEd(null)}>Cancelar</button></div></div>
  ); }
  return (
    <div className="card stack"><div className="secthead"><h3>Agendamento</h3><button className="btn sm" onClick={() => setEd({ online: p.agenda_online, auto: ehAuto, min: ehAuto ? auto : passo })}>Editar</button></div>
      <dl className="view"><dt>Como o cliente agenda</dt><dd>{p.agenda_online ? "On-line, pelo site" : "Só pelo WhatsApp"}</dd>
        <dt>Horários a cada</dt><dd>{fmtDur(passo)}</dd></dl>
      <p className="muted" style={{ fontSize: ".82rem" }}>{ehAuto ? (mais ? <>Igual ao seu serviço mais rápido ({mais.nome}). </> : null) : <>Tempo escolhido por você. </>}{ex(passo)}</p></div>
  );
}

function AbaPagamento({ p }: { p: Fornecedor }) {
  const app = useApp();
  const [d, setD] = useState<{ modo: PagModo; pct: number; pix: string } | null>(null);
  const [erroPag, setErroPag] = useState("");
  const editarPag = (v: typeof d) => { setErroPag(""); setD(v); };
  async function salvarPag() {
    if (!d) return;
    if (d.modo === "parcial" && !(d.pct >= 5 && d.pct <= 95)) { setErroPag("O sinal precisa ficar entre 5% e 95%."); return; }
    setErroPag("");
    if (await salvarForn(app, p.id, { pag_modo: d.modo, pag_percentual: d.modo === "integral" ? 100 : d.modo === "parcial" ? d.pct : p.pag_percentual, pix: d.pix.trim() }, "Regra de pagamento salva.")) setD(null);
  }
  const o = (v: PagModo, t: string, sub: string) => <label className={d!.modo === v ? "on" : ""}><input type="radio" name="pg-modo" checked={d!.modo === v} onChange={() => editarPag({ ...d!, modo: v })} /><span><b>{t}</b><br /><span className="muted" style={{ fontSize: ".85rem" }}>{sub}</span></span></label>;
  return <>
    {d ? (
      <div className="card stack" style={{ maxWidth: 680 }}><h3>Editar confirmação e pagamento</h3>
        <div className="opts">{o("nenhum", "Confirmar na hora", "A reserva é confirmada assim que o cliente agenda. O pagamento é feito no local.")}
          {o("parcial", "Confirmar após sinal (pagamento parcial)", "O horário fica reservado e só é confirmado depois que o cliente paga uma parte do valor.")}
          {o("integral", "Confirmar após pagamento integral", "O cliente paga o valor total para confirmar o horário.")}</div>
        {d.modo === "parcial" && <label className="field" style={{ maxWidth: 220 }}><span>Percentual do sinal (%)</span><input type="number" min="5" max="95" step="5" value={d.pct} onChange={(e) => editarPag({ ...d, pct: Number(e.target.value) })} /></label>}
        {d.modo !== "nenhum" && !p.recebe_pix && <p className="muted" style={{ fontSize: ".85rem" }}>Para cobrar antes pelo Pix, crie também sua conta de recebimento logo abaixo.</p>}
        {erroPag && <div className="errbox" role="alert">{erroPag}</div>}
        <div className="row"><button className="btn primary" onClick={salvarPag}>Salvar</button><button className="btn" onClick={() => editarPag(null)}>Cancelar</button></div>
      </div>
    ) : (
      <div className="card stack" style={{ maxWidth: 680 }}><div className="secthead"><h3>Confirmação e pagamento</h3><button className="btn sm" onClick={() => setD({ modo: p.pag_modo, pct: p.pag_percentual === 100 ? 30 : p.pag_percentual, pix: p.pix })}>Editar</button></div><Lock />
        <dl className="view"><dt>Regra</dt><dd>{pagTexto(p)}</dd></dl>
        {p.pag_modo !== "nenhum" && <p className="muted" style={{ fontSize: ".85rem" }}>Enquanto o pagamento não é feito, o horário fica reservado e aparece como &quot;Aguardando pagamento&quot;. Você também pode confirmar manualmente um pagamento recebido por fora.</p>}
      </div>
    )}
    <ContaRecebimento p={p} />
  </>;
}

/** conta Asaas do profissional: é para onde vai o dinheiro dos Pix (subconta da conta do AgendAqui) */
function ContaRecebimento({ p }: { p: Fornecedor }) {
  const app = useApp();
  const pj = (app.privado?.cpf || "").length === 14;
  const [st, setSt] = useState<{ ligado: boolean; teste: boolean } | null>(null);
  const [rec, setRec] = useState<{ email: string } | null>(null);
  const [abrir, setAbrir] = useState(false);
  const [env, setEnv] = useState(false);
  const [erro, setErro] = useState("");
  const [d, setD] = useState({ nome: "", email: app.perfil?.email || "", nascimento: app.privado?.nascimento || "", tipo: "MEI", renda: "", cep: "", endereco: "", numero: "", complemento: "", bairro: "" });
  useEffect(() => {
    fetch("/api/asaas/conta").then((r) => r.json()).then(setSt).catch(() => setSt({ ligado: false, teste: false }));
    supa().from("recebimentos").select("email").eq("fornecedor_id", p.id).maybeSingle().then(({ data }: { data: { email: string } | null }) => setRec(data));
  }, [p.id, p.recebe_pix]);
  const campo = (k: keyof typeof d, rot: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) =>
    <label className="field"><span>{rot}</span><input value={d[k]} onChange={(e) => setD({ ...d, [k]: e.target.value })} {...extra} /></label>;
  async function buscarCep(v: string) {
    const c = digits(v); if (c.length !== 8) return;
    try { const j = await (await fetch(`https://viacep.com.br/ws/${c}/json/`)).json(); if (!j.erro) setD((x) => ({ ...x, endereco: x.endereco || j.logradouro || "", bairro: x.bairro || j.bairro || "" })); } catch { /* digita à mão */ }
  }
  async function enviar(e: React.FormEvent) {
    e.preventDefault(); if (env) return; setErro(""); setEnv(true);
    try {
      const r = await fetch("/api/asaas/conta", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(d) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErro(j.erro || "Não foi possível criar a conta agora."); return; }
      setAbrir(false); await app.recarregar();
      app.aviso("Conta de recebimento criada", `O Asaas vai mandar um e-mail para ${j.email} para você criar a senha e enviar seus documentos. É lá que você vê e saca o dinheiro dos Pix.`);
    } catch { setErro("Sem conexão. Tente de novo."); } finally { setEnv(false); }
  }
  if (!st) return null;
  if (!st.ligado) return <div className="card stack" style={{ maxWidth: 680 }}><h3>Receber pelo Pix</h3>
    <p className="muted" style={{ fontSize: ".85rem" }}>Em breve você poderá receber por Pix e cartão pelo Mercado Pago, com confirmação automática. Por enquanto, seus clientes pagam no local.</p></div>;
  if (p.recebe_pix) return <div className="card stack" style={{ maxWidth: 680 }}><h3>Receber pelo Pix</h3>
    <p>✓ Conta de recebimento ativa{st.teste ? " (modo de teste)" : ""}. Os Pix dos seus clientes caem na sua conta Asaas e o agendamento é confirmado sozinho.</p>
    <p className="muted" style={{ fontSize: ".85rem" }}>Para ver o saldo e sacar, entre em asaas.com com o e-mail {rec?.email || "que você cadastrou"}. Se ainda não criou a senha, procure o e-mail do Asaas (veja também o spam). A taxa do Asaas sai de cada Pix recebido.</p></div>;
  return <div className="card stack" style={{ maxWidth: 680 }}><h3>Receber pelo Pix</h3>
    <p className="muted" style={{ fontSize: ".85rem" }}>Para cobrar sinal ou pagamento antecipado, crie sua conta de recebimento. O dinheiro dos Pix cai direto nela e o agendamento é confirmado sozinho quando o cliente paga. Enquanto não tiver a conta, seus clientes pagam no local.</p>
    {!abrir ? <div className="row"><button className="btn primary" onClick={() => setAbrir(true)}>Criar conta de recebimento</button></div> : (
      <form className="stack" onSubmit={enviar}>
        <p className="muted" style={{ fontSize: ".82rem" }}>A conta é aberta no Asaas, parceiro de pagamentos do {MARCA.nome}, no seu {pj ? "CNPJ" : "CPF"} cadastrado.</p>
        {campo("nome", pj ? "Nome da empresa (como no CNPJ)" : "Seu nome completo", { placeholder: pj ? p.nome : app.perfil?.nome || "" })}
        {campo("email", "E-mail para entrar no Asaas", { type: "email", required: true })}
        {pj
          ? <label className="field"><span>Tipo da empresa</span><select value={d.tipo} onChange={(e) => setD({ ...d, tipo: e.target.value })}>
              <option value="MEI">MEI</option><option value="LIMITED">Limitada (LTDA)</option><option value="INDIVIDUAL">Empresário individual</option><option value="ASSOCIATION">Associação</option></select></label>
          : campo("nascimento", "Data de nascimento", { type: "date", required: true })}
        {campo("renda", pj ? "Faturamento mensal aproximado (R$)" : "Renda mensal aproximada (R$)", { inputMode: "decimal", required: true })}
        {campo("cep", "CEP", { inputMode: "numeric", required: true, onBlur: (e) => buscarCep(e.target.value) })}
        {campo("endereco", "Endereço (rua)", { required: true })}
        <div className="row" style={{ gap: 8 }}>{campo("numero", "Número", { required: true })}{campo("complemento", "Complemento")}</div>
        {campo("bairro", "Bairro", { required: true })}
        {erro && <div className="errbox" role="alert">{erro}</div>}
        <div className="row"><button className="btn primary" disabled={env}>{env ? "Criando…" : "Criar conta"}</button><button type="button" className="btn" onClick={() => setAbrir(false)}>Cancelar</button></div>
      </form>
    )}
  </div>;
}

function AbaFotos({ p }: { p: Fornecedor }) {
  const app = useApp();
  const cats = p.port_cats; const port = p.portfolio;
  const [upCat, setUpCat] = useState(cats[0] || "");
  const [nova, setNova] = useState(""); const [env, setEnv] = useState(false);
  const uid = app.uid!;
  const erroImg = (e: unknown) => app.toast(e instanceof Error && e.message === "imagem" ? "Não consegui abrir essa imagem. Tente um arquivo JPG ou PNG." : msgErro(e));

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
    <div className="card stack"><h3>Portfólio <span className="muted" style={{ fontWeight: 400 }}>({port.length} de {MAXPORT} fotos)</span></h3>
      <div className="stack" style={{ gap: 8 }}><span className="label">Categorias</span>
        <div className="row" style={{ gap: 6 }}>{cats.length ? cats.map((c) => <span key={c} className="chip cat">{c} · {port.filter((x) => x.categoria === c).length}<button className="chipx" onClick={() => tirarCat(c)} aria-label={`Remover categoria ${c}`}>✕</button></span>)
          : <span className="muted" style={{ fontSize: ".88rem" }}>Nenhuma categoria ainda. Crie categorias como &quot;Cortes&quot;, &quot;Antes e depois&quot; ou &quot;Eventos&quot;.</span>}</div>
        <div className="row" style={{ flexWrap: "nowrap", maxWidth: 420 }}><input placeholder="Nova categoria" value={nova} onChange={(e) => setNova(e.target.value)} /><button className="btn" onClick={criarCat}>Criar</button></div></div>
      <div className="row upbar"><label className="field" style={{ minWidth: 180 }}><span>Categoria das fotos novas</span>{catSel(upCat, setUpCat)}</label>
        <label className={"btn primary" + (port.length >= MAXPORT || env ? " disabled" : "")}>{env ? "Enviando…" : "+ Adicionar fotos"}<input type="file" accept="image/*" multiple hidden disabled={port.length >= MAXPORT} onChange={(e) => { adicionar(e.target.files); e.target.value = ""; }} /></label>
        <span className="muted" style={{ fontSize: ".82rem" }}>Você pode selecionar várias fotos de uma vez.</span></div>
      {port.length ? <div className="stack" style={{ gap: 14 }}>{[...cats, ""].map((c) => {
        const fs = port.filter((x) => (cats.includes(x.categoria) ? x.categoria : "") === c);
        if (!fs.length) return null;
        return <section key={c || "_sem"} className="stack" style={{ gap: 8 }}><h4 style={{ margin: 0 }}>{c || "Sem categoria"} <span className="muted" style={{ fontWeight: 400 }}>({fs.length})</span></h4>
          <div className="port">{fs.map((x) => { const i = port.indexOf(x); return <div key={x.id} className="pitem"><img src={x.url} alt={`Foto ${i + 1} do portfólio`} />
            <button className="btn sm danger" onClick={() => apagar(x.id, x.url)} aria-label={`Remover foto ${i + 1}`}>✕</button>{catSel(cats.includes(x.categoria) ? x.categoria : "", (v) => mudarCat(x.id, v), `Categoria da foto ${i + 1}`)}</div>; })}</div></section>;
      })}</div>
        : <div className="empty">Nenhuma foto ainda. Adicione fotos dos seus trabalhos, do antes e depois ou do seu espaço.</div>}
    </div>
  </>;
}

/** valores previstos e atendidos (saíram da Agenda e ficam no Perfil) */
function Valores({ rs }: { rs: Reserva[] }) {
  const t = today(), mes = t.slice(0, 7), de7 = addDays(t, -6);
  // só agendamentos confirmados contam
  const ok = rs.filter((b) => statusReal(b) === "ativa");
  const soma = (l: Reserva[]) => l.reduce((s, b) => s + Number(b.preco), 0);
  const comb = (l: Reserva[]) => l.some((b) => b.a_combinar);
  const doMes = ok.filter((b) => b.data.slice(0, 7) === mes && b.data <= t);
  const sete = ok.filter((b) => b.data >= de7 && b.data <= t);
  const hoje = ok.filter((b) => b.data === t);
  const feitos = doMes.filter((b) => isPast(b));
  const futuros = ok.filter((b) => !isPast(b));
  const recebido = soma(feitos) + futuros.filter((b) => b.data.slice(0, 7) === mes).reduce((s, b) => s + Number(b.pago), 0);
  const aReceber = futuros.reduce((s, b) => s + Math.max(0, Number(b.preco) - Number(b.pago)), 0);
  const v = (n: number, l: Reserva[]) => <>{brl(n)}{comb(l) && <span className="muted" style={{ fontWeight: 400 }}> + a combinar</span>}</>;
  return <div className="card stack"><h3>Valores</h3>
    <dl className="view">
      <dt>Acumulado no mês</dt><dd className="price">{v(soma(doMes), doMes)}</dd>
      <dt>Últimos 7 dias</dt><dd className="price">{v(soma(sete), sete)}</dd>
      <dt>Hoje</dt><dd className="price">{v(soma(hoje), hoje)}</dd>
      <dt>Recebidos no mês</dt><dd className="price">{v(recebido, feitos)}</dd>
      <dt>A receber</dt><dd className="price">{v(aReceber, futuros)}</dd>
    </dl>
    <p className="muted" style={{ fontSize: ".8rem" }}>Contam só os agendamentos confirmados. Recebidos são os atendimentos já feitos no mês mais o que foi pago adiantado. A receber é o que falta dos próximos agendamentos.</p></div>;
}

/** foto de perfil do negócio (fica na aba Perfil) */
function FotoPerfil({ p }: { p: Fornecedor }) {
  const app = useApp(); const [env, setEnv] = useState(false); const [recorte, recortar] = useRecorte();
  async function trocar(fl: FileList | null) {
    const bruto = fl?.[0]; if (!bruto) return;
    const file = await recortar(bruto, { aspecto: 1, redondo: true, largura: 400, titulo: "Ajustar foto de perfil" }); if (!file) return;
    setEnv(true);
    try { const url = await subirFoto(file, 400, app.uid!); const antiga = p.foto; if (await salvarForn(app, p.id, { foto: url }, "Foto atualizada.") && antiga) apagarFoto(antiga); }
    catch (e) { app.toast(e instanceof Error && e.message === "imagem" ? "Não consegui abrir essa imagem. Tente um arquivo JPG ou PNG." : msgErro(e)); } finally { setEnv(false); }
  }
  async function remover() { const antiga = p.foto; if (await salvarForn(app, p.id, { foto: "" }, "Foto removida.") && antiga) apagarFoto(antiga); }
  return <div className="card stack">{recorte}<h3>Foto de perfil</h3><div className="row"><Avatar id={p.id} nome={p.nome} foto={p.foto} size={96} />
    <div className="stack" style={{ gap: 6 }}><label className={"btn" + (env ? " disabled" : "")}>{env ? "Enviando…" : p.foto ? "Trocar foto" : "Adicionar foto"}<input type="file" accept="image/*" hidden onChange={(e) => { trocar(e.target.files); e.target.value = ""; }} /></label>
      {p.foto && <button className="btn sm danger" onClick={remover}>Remover</button>}</div></div>
    <p className="muted" style={{ fontSize: ".82rem" }}>Use uma foto sua ou o logotipo do negócio. Ela também aparece no seu perfil de cliente.</p></div>;
}

/** foto de capa do negócio (fica na aba Perfil) */
function FotoCapa({ p }: { p: Fornecedor }) {
  const app = useApp(); const [env, setEnv] = useState(false); const [recorte, recortar] = useRecorte();
  async function trocar(fl: FileList | null) {
    const bruto = fl?.[0]; if (!bruto) return;
    const file = await recortar(bruto, { aspecto: 3, largura: 1400, titulo: "Ajustar capa" }); if (!file) return;
    setEnv(true);
    try { const url = await subirFoto(file, 1400, app.uid!); const antiga = p.capa; if (await salvarForn(app, p.id, { capa: url }, "Capa atualizada.") && antiga) apagarFoto(antiga); }
    catch (e) { app.toast(e instanceof Error && e.message === "imagem" ? "Não consegui abrir essa imagem. Tente um arquivo JPG ou PNG." : msgErro(e)); } finally { setEnv(false); }
  }
  async function remover() { const antiga = p.capa; if (await salvarForn(app, p.id, { capa: "" }, "Capa removida.") && antiga) apagarFoto(antiga); }
  return <div className="card stack">{recorte}<h3>Foto de capa</h3><div className="cover" style={{ ...coverStyle(p), height: 110, margin: 0 }} />
    <div className="row"><label className={"btn" + (env ? " disabled" : "")}>{env ? "Enviando…" : p.capa ? "Trocar capa" : "Adicionar capa"}<input type="file" accept="image/*" hidden onChange={(e) => { trocar(e.target.files); e.target.value = ""; }} /></label>
      {p.capa && <button className="btn sm danger" onClick={remover}>Remover</button>}</div>
    <p className="muted" style={{ fontSize: ".82rem" }}>Aparece no topo da sua página e na busca. Uma imagem larga do seu espaço funciona melhor.</p></div>;
}

function AbaPerfil({ p, rs }: { p: Fornecedor; rs: Reserva[] }) {
  const app = useApp(); const cidades = useCidades();
  const [d, setD] = useState<null | { nome: string; cats: string[]; tel: string; uf: string; cidade: string; end: string; maps: string; desc: string }>(null);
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
    if (!x.cats.length) { app.toast("Marque pelo menos um tipo de serviço."); return; }
    const g = geo || (ml !== p.maps_link ? lerLinkMaps(ml, cidades).geo || null : p.geo_lat != null ? { lat: p.geo_lat, lng: p.geo_lng! } : null);
    if (await salvarForn(app, p.id, { nome, categoria: x.cats[0], categorias: x.cats, telefone: x.tel, uf: x.uf, cidade: x.cidade, endereco: x.end, descricao: x.desc, maps_link: ml, geo_lat: g?.lat ?? null, geo_lng: g?.lng ?? null }, "Perfil salvo.")) { setD(null); setGeo(null); setMsgLocal(""); }
  }

  const main = d ? (
    <div className="card stack"><h3>Editar perfil</h3>
      <label className="field"><span>Nome do negócio</span><input value={d.nome} onChange={set("nome")} /></label>
      <div className="field"><span>Tipos de serviço (pode marcar mais de um; o primeiro marcado é o principal)</span>
        <div className="catpick">{[...d.cats, ...CATS.filter((c) => !d.cats.includes(c))].map((c) => { const on = d.cats.includes(c); return (
          <label key={c} className={on ? "on" : ""}><input type="checkbox" checked={on} onChange={() => setD({ ...d, cats: on ? d.cats.filter((x) => x !== c) : [...d.cats, c] })} />{c}</label>); })}</div></div>
      <label className="field"><span>Telefone</span><input value={d.tel} onChange={set("tel")} /></label>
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
    <div className="card stack"><div className="secthead"><h3>Perfil do negócio</h3><div className="row"><button className="btn sm" onClick={() => setD({ nome: p.nome, cats: p.categorias, tel: p.telefone, uf: p.uf, cidade: p.cidade, end: p.endereco, maps: p.maps_link, desc: p.descricao })}>Editar</button></div></div><Lock />
      <dl className="view"><dt>Nome</dt><dd>{p.nome}</dd><dt>Tipos de serviço</dt><dd>{p.categorias.join(", ")}</dd><dt>Telefone</dt><dd><span className="row" style={{ gap: 8 }}>{p.telefone}<WaBtn tel={p.telefone} /></span></dd>
        <dt>Cidade</dt><dd>{p.cidade}/{p.uf}</dd>
        {p.endereco && <><dt>Endereço</dt><dd>{p.endereco}</dd></>}
        {(p.endereco || p.maps_link) && <><dt>Google Maps</dt><dd>{p.maps_link ? <a href={p.maps_link} target="_blank" rel="noopener">Local marcado no mapa</a> : <span className="muted">Usando o endereço. Edite para colar o link do seu local.</span>}</dd></>}
        <dt>Descrição</dt><dd style={{ fontWeight: 400 }}>{p.descricao}</dd></dl>
    </div>
  );
  return <div className="split" style={{ alignItems: "start" }}><div className="stack">{main}<FotoPerfil p={p} /><FotoCapa p={p} /></div><div className="stack"><Valores rs={rs} /><GoogleAgendaCard /><TemaCard tema={app.tema} setTema={app.setTema} /></div></div>;
}
