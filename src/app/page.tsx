"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useApp } from "@/components/App";
import { Avatar, Carregando, Ico } from "@/components/ui";
import { buscarFornecedores, numerosComunidade, type Numeros, ocupados as buscarOcupados } from "@/lib/dados";
import { addDays, fmtDate, today } from "@/lib/datas";
import { brl, msgErro } from "@/lib/formato";
import { aceitaOnline, coverStyle, inPeriod, nextFree, servicoMaisCurto, slots } from "@/lib/regras";
import { CATS, UFN } from "@/lib/constantes";
import { useCidades } from "@/lib/cidades";
import type { Fornecedor, Ocupado } from "@/lib/tipos";
import { MARCA } from "@/config/marca";
import { Estrelas } from "@/components/Estrelas";

const LUPA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';
const SETA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';

export default function Busca() {
  const app = useApp();
  const cidades = useCidades();
  const [q, setQ] = useState(""); const [uf, setUf] = useState(""); const [cidade, setCidade] = useState("");
  const [cat, setCat] = useState(""); const [data, setData] = useState(today()); const [periodo, setPeriodo] = useState("");
  const [aberta, setAberta] = useState(false);
  const [lista, setLista] = useState<Fornecedor[] | null>(null);
  const [oc, setOc] = useState<Ocupado[]>([]);
  const [nums, setNums] = useState<Numeros | null | undefined>(undefined);
  useEffect(() => { numerosComunidade().then(setNums); }, [app.versao]);
  // por padrão a busca começa na cidade e no estado de quem está usando
  const [padrao, setPadrao] = useState(false);
  useEffect(() => {
    const u = new URL(window.location.href);
    if (u.searchParams.get("conta") === "excluida") { app.toast("Sua conta foi excluída."); window.history.replaceState(null, "", "/"); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (padrao || app.carregando) return;
    setPadrao(true);
    if (app.perfil?.uf) { setUf(app.perfil.uf); setCidade(app.perfil.cidade || ""); }
  }, [padrao, app.carregando, app.perfil]);

  useEffect(() => {
    if (!padrao) return;
    let vivo = true;
    (async () => {
      try {
        const fs = await buscarFornecedores({ uf, cidade, cat });
        const o = await buscarOcupados(fs.map((f) => f.id), today(), addDays(today(), 60));
        if (vivo) { setLista(fs); setOc(o); }
      } catch (e) { if (vivo) { setLista([]); app.toast(msgErro(e)); } }
    })();
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [padrao, uf, cidade, cat, app.versao]);

  const cards = useMemo(() => {
    if (!lista) return null;
    const qq = q.trim().toLowerCase();
    const com: React.ReactNode[] = [], sem: React.ReactNode[] = [];
    for (const p of lista.filter((p) => !qq || p.nome.toLowerCase().includes(qq) || p.categorias.some((c) => c.toLowerCase().includes(qq)) || p.servicos.some((s) => s.nome.toLowerCase().includes(qq)))) {
      const head = (
        <><Link href={`/f/${p.slug}`} className="pcover" style={coverStyle(p)} aria-label={`Ver a página de ${p.nome}`} tabIndex={-1} /><div className="head"><Link href={`/f/${p.slug}`} className="avlink" tabIndex={-1} aria-hidden="true"><Avatar id={p.id} nome={p.nome} foto={p.foto} /></Link>
          <div className="meta"><h3><Link href={`/f/${p.slug}`}>{p.nome}</Link></h3>
            {p.nota_qtd > 0 && <div style={{ marginTop: 2 }}><Estrelas media={p.nota_media} qtd={p.nota_qtd} size={14} curto /></div>}
            <div className="row" style={{ gap: 6, marginTop: 4 }}>{p.categorias.slice(0, 2).map((c) => <span key={c} className="chip cat">{c}</span>)}{p.categorias.length > 2 && <span className="chip">+{p.categorias.length - 2}</span>}<span className="muted" style={{ fontSize: ".85rem" }}>{p.cidade} · {p.uf}</span></div></div></div></>
      );
      const svc = (qq && p.servicos.find((s) => s.nome.toLowerCase().includes(qq))) || servicoMaisCurto(p);
      // dia de hoje sem horário (o padrão) não esconde ninguém; só filtra quando a pessoa escolhe dia ou horário
      const filtra = (data && data !== today()) || !!periodo;
      if (!svc) {
        if (filtra) continue;
        sem.push(<article key={p.id} className="card pcard">{head}<p className="muted" style={{ fontSize: ".9rem" }}>Ainda não cadastrou serviços para agendamento.</p><div className="foot"><span /><Link className="btn sm" href={`/f/${p.slug}`}>Ver perfil</Link></div></article>);
        continue;
      }
      let date: string | null, times: string[];
      if (data) { date = data; times = slots(p, data, svc.duracao, oc).filter((t) => inPeriod(t, periodo)); }
      else { const n = nextFree(p, svc.duracao, oc, periodo); date = n && n.date; times = n ? n.times : []; }
      if (filtra && !times.length) continue;
      // o próprio negócio, usando como cliente: só mostra, sem agendar
      const meu = !!app.uid && app.uid === p.dono_id && app.modoCliente;
      const comPreco = p.servicos.filter((s) => !s.a_combinar); const from = comPreco.length ? Math.min(...comPreco.map((s) => s.preco)) : null;
      (times.length ? com : sem).push(
        <article key={p.id} className="card pcard">{head}
          <p className="muted" style={{ fontSize: ".9rem" }}>{p.descricao}</p>
          <div>{aceitaOnline(p) && <div className="label" style={{ marginBottom: 6 }}>{times.length ? `Livre ${date === today() ? "hoje" : fmtDate(date!)} · ${svc.nome}` : data ? `Sem horários livres ${data === today() ? "hoje" : "neste dia"}` : "Sem horários livres no momento"}</div>}
            {meu ? <p className="muted" style={{ fontSize: ".85rem" }}>Este é o seu negócio. Para agendar clientes, use como profissional.</p>
            : !aceitaOnline(p) ? <p className="muted" style={{ fontSize: ".85rem" }}>Este profissional agenda pelo WhatsApp por enquanto.</p>
            : <div className="slots">{times.slice(0, 6).map((t) => <button key={t} className="slot" onClick={() => app.agendar({ fornecedorId: p.id, data: date!, hora: t })}>{t}</button>)}
              {times.length > 6 && <Link className="slot" style={{ textDecoration: "none" }} href={`/f/${p.slug}`}>+{times.length - 6}</Link>}</div>}</div>
          <div className="foot"><span className="muted" style={{ fontSize: ".85rem" }}>{from === null ? <>Preço <b style={{ color: "var(--ink)" }}>a combinar</b></> : <>a partir de <b className="price" style={{ color: "var(--ink)" }}>{brl(from)}</b></>}</span>
            <span className="row" style={{ gap: 6 }}><Link className="btn sm" href={`/f/${p.slug}`}>Ver perfil</Link>
              {!meu && <button className="btn sm primary" onClick={() => app.agendar({ fornecedorId: p.id, data: times.length ? date! : undefined })}>Agendar</button>}</span></div>
        </article>
      );
    }
    return [...com, ...sem];
  }, [lista, oc, q, data, periodo, app]);

  const anyFilter = q || uf || cidade || cat || data !== today() || periodo;
  const PER: Record<string, string> = { manha: "Manhã", tarde: "Tarde", noite: "Noite" };
  const resumo = [cidade ? `${cidade} · ${uf}` : uf, cat, data !== today() ? fmtDate(data) : "", PER[periodo] || ""].filter(Boolean).join(" · ");
  return (
    <>
      <section className="hero">
        <div><h1>Encontre um profissional e marque seu horário</h1><div className="label" style={{ marginTop: 2 }}>Agendamento online</div></div>
        {!aberta ? (
          <button type="button" className="buscabar" onClick={() => setAberta(true)} aria-expanded="false">
            <Ico svg={LUPA} /><span className="bb-txt"><span>{q || "Buscar serviço ou profissional"}</span>
              {resumo && <small>{resumo}</small>}</span><Ico svg={SETA} className="bb-seta" />
          </button>
        ) : (
        <form className="search" onSubmit={(e) => e.preventDefault()}>
          <button type="button" className="bb-fechar" onClick={() => setAberta(false)} aria-label="Recolher a busca"><Ico svg={SETA} /></button>
          <label className="field q"><span>Serviço ou profissional</span><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ex.: corte, fisioterapia, banho" /></label>
          <label className="field"><span>Estado</span><select value={uf} onChange={(e) => { setUf(e.target.value); setCidade(""); }}><option value="">Todos</option>{Object.keys(UFN).map((u) => <option key={u} value={u}>{u} · {UFN[u]}</option>)}</select></label>
          <label className="field"><span>Cidade</span><select value={cidade} disabled={!uf} onChange={(e) => setCidade(e.target.value)}><option value="">{uf ? "Todas" : "Escolha o estado"}</option>{uf && (cidades?.[uf] || []).map((c) => <option key={c}>{c}</option>)}</select></label>
          <label className="field q"><span>Tipo de serviço</span><select value={cat} onChange={(e) => setCat(e.target.value)}><option value="">Todos</option>{CATS.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label className="field"><span>Dia</span><input type="date" min={today()} value={data} onChange={(e) => setData(e.target.value)} /></label>
          <label className="field"><span>Horário</span><select value={periodo} onChange={(e) => setPeriodo(e.target.value)}><option value="">Qualquer</option><option value="manha">Manhã (até 12h)</option><option value="tarde">Tarde (12h às 18h)</option><option value="noite">Noite (após 18h)</option></select></label>
        </form>
        )}
      </section>
      {!anyFilter ? <Convite nums={nums} logado={!!app.uid} /> : !cards ? <Carregando /> : <>
        <div className="row" style={{ justifyContent: "space-between", marginBottom: 12 }}>
          <h2>{cards.length} {cards.length === 1 ? "profissional encontrado" : "profissionais encontrados"}</h2>
          {anyFilter && <button className="btn sm" onClick={() => { setQ(""); setUf(""); setCidade(""); setCat(""); setData(today()); setPeriodo(""); }}>Limpar filtros</button>}
        </div>
        {cards.length ? <div className="results">{cards}</div> : <div className="empty">Nenhum profissional com esses filtros. Tente outro dia ou horário, ou limpe os filtros.</div>}
      </>}
    </>
  );
}

/** busca sem nenhum filtro: em vez da lista, os números da comunidade e um convite */
function Convite({ nums, logado }: { nums: Numeros | null | undefined; logado: boolean }) {
  if (nums === undefined) return <Carregando />;
  const N = ({ v }: { v: number }) => <b className="convite-n">{v.toLocaleString("pt-BR")}</b>;
  return (
    <div className="card convite">
      {nums && <p className="convite-frase">
        Já somos <N v={nums.profissionais} /> {nums.profissionais === 1 ? "profissional cadastrado" : "profissionais cadastrados"} e <N v={nums.clientes} /> {nums.clientes === 1 ? "cliente" : "clientes"}
        {nums.agendamentos != null && <> e já fizemos <N v={nums.agendamentos} /> {nums.agendamentos === 1 ? "agendamento" : "agendamentos"}</>}, facilitando a vida dos nossos usuários.
      </p>}
      {logado
        ? <>
          <h2>Que bom ter você nesta comunidade!</h2>
          <p className="muted">Use a busca acima para escolher o serviço, a cidade ou o dia e encontrar o seu profissional.</p>
        </>
        : <>
          <h2>Venha fazer parte dessa comunidade!</h2>
          <div className="row" style={{ gap: 8, justifyContent: "center", marginTop: 14 }}>
            <Link className="btn primary" href="/entrar?aba=criar">Criar minha conta grátis</Link>
          </div>
          <p className="muted" style={{ fontSize: ".85rem", marginTop: 12 }}>Ou use a busca acima para ver os profissionais.</p>
        </>}
    </div>
  );
}
