"use client";
import { supa } from "@/lib/supabase/client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useApp } from "@/components/App";
import { Avatar, Barra, CalendarioMes, Carregando, Ico, WaBtn } from "@/components/ui";
import { Ticket } from "@/components/Ticket";
import { CALPLUS, PIN, WALOGO } from "@/components/icones";
import { fornecedorPorSlug, minhasAvaliacoes, ocupados as buscarOcupados } from "@/lib/dados";
import { addDays, fmtDate, iso, today } from "@/lib/datas";
import { durTxt, msgErro, precoTxt } from "@/lib/formato";
import { aceitaOnline, coverStyle, isOpen, mapsUrl, nextFree, pagTexto, remTexto, servicoMaisCurto, slots } from "@/lib/regras";
import { DIAS_LONG, ORDEM } from "@/lib/constantes";
import { MARCA } from "@/config/marca";
import { ABAS_GESTAO, AbaGestao } from "@/components/painel/Abas";
import type { Avaliacao, Fornecedor, Ocupado, Reserva } from "@/lib/tipos";
import { PAGAMENTOS_ATIVOS } from "@/config/pagamentos";
import { CartaoAvaliacoes, Estrelas } from "@/components/Estrelas";
import { CompartilharLink } from "@/components/CompartilharLink";
import { linkAgenda } from "@/lib/link";

/** barra de abas que corre para o lado no celular: mostra uma seta e um esmaecido onde há mais opções */
function AbasRolaveis({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [lados, setLados] = useState({ esq: false, dir: false });
  const medir = () => { const el = ref.current; if (!el) return; setLados({ esq: el.scrollLeft > 4, dir: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 }); };
  useEffect(() => {
    const el = ref.current; if (!el) return;
    // a aba aberta aparece na tela
    const on = el.querySelector<HTMLElement>("button.on");
    if (on) el.scrollLeft = on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2;
    medir(); window.addEventListener("resize", medir); return () => window.removeEventListener("resize", medir);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const rolar = (d: number) => ref.current?.scrollBy({ left: d * ref.current.clientWidth * 0.6, behavior: "smooth" });
  return <div className={"tabswrap" + (lados.esq ? " esq" : "") + (lados.dir ? " dir" : "")}>
    <div className="tabs" ref={ref} onScroll={medir}>{children}</div>
    {lados.esq && <button type="button" className="tabseta esq" aria-label="Ver abas anteriores" onClick={() => rolar(-1)}>‹</button>}
    {lados.dir && <button type="button" className="tabseta dir" aria-label="Ver mais abas" onClick={() => rolar(1)}>›</button>}
  </div>;
}

/** no computador (tela larga), o bloco já vem aberto; no celular continua fechado */
function abrirNoPc(el: HTMLDetailsElement | null) {
  if (el && !el.dataset.ini) { el.dataset.ini = "1"; if (window.matchMedia("(min-width: 861px)").matches) el.open = true; }
}

export function PaginaFornecedor({ slug }: { slug: string }) {
  const app = useApp();
  const router = useRouter(); const sp = useSearchParams();
  const aba = sp.get("aba") || "";
  const [p, setP] = useState<Fornecedor | null | undefined>(undefined);
  const [oc, setOc] = useState<Ocupado[]>([]);
  const [svcId, setSvcId] = useState(""); const [data, setData] = useState(""); const [mes, setMes] = useState("");
  const [openSvc, setOpenSvc] = useState<Set<string>>(new Set());
  const [portCat, setPortCat] = useState<string | null>(null);

  /** marcou "Sou cliente" nesta página */
  const [souCli, setSouCli] = useState(false); const [envCli, setEnvCli] = useState(false);
  /** agendamentos da pessoa com este profissional (histórico) e as avaliações que ela deu */
  const [hist, setHist] = useState<Reserva[]>([]);
  const [avs, setAvs] = useState<Record<string, Avaliacao>>({});

  useEffect(() => {
    (async () => {
      try {
        const f = await fornecedorPorSlug(slug);
        if (!f) { setP(null); return; }
        const o = await buscarOcupados([f.id], today(), addDays(today(), 120));
        setP(f); setOc(o);
        if (!svcId || !f.servicos.find((s) => s.id === svcId)) {
          const sv = servicoMaisCurto(f);
          if (sv) { const n = nextFree(f, sv.duracao, o); const d = n ? n.date : today(); setSvcId(sv.id); setData(d); setMes(d.slice(0, 7)); }
        }
      } catch (e) { app.toast(msgErro(e)); setP(null); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, app.versao]);

  useEffect(() => {
    if (!p || !app.uid) return;
    (async () => {
      const { data: minhas } = await supa().from("reservas").select("*").eq("fornecedor_id", p.id).eq("cliente_id", app.uid!).order("data", { ascending: false }).order("hora", { ascending: false });
      const lista = ((minhas || []) as Reserva[]).map((r) => ({ ...r, itens: r.itens || [], preco: Number(r.preco), exigido: Number(r.exigido), pago: Number(r.pago) }));
      const count = lista.length;
      setHist(lista);
      if (count) minhasAvaliacoes(app.uid!).then(setAvs);

      const { data: v } = await supa().from("vinculos").select("ativo").eq("fornecedor_id", p.id).eq("cliente_id", app.uid!).maybeSingle();
      // quem já agendou conta como cliente, a não ser que tenha desmarcado
      setSouCli(v ? !!v.ativo : !!count);
    })();
  }, [p, app.uid, app.versao]);

  if (p === undefined) return <Carregando />;
  if (p === null) return <div className="empty">Profissional não encontrado. <Link href="/">Voltar à busca</Link></div>;

  const dono = app.uid === p.dono_id;
  /** dono usando como profissional: gerencia a página e agenda clientes */
  const mine = dono && !app.modoCliente;
  /** dono usando como cliente: só vê a página, sem agendar */
  const semAgendar = dono && app.modoCliente;
  const logado = !!app.uid;
  const pedirConta = () => app.aviso("Crie uma conta para continuar", "Para falar com o profissional e ver o endereço, crie sua conta grátis ou entre.", { icone: false, acao: { texto: "Criar conta / Entrar", href: "/entrar?volta=" + encodeURIComponent(location.pathname) } });
  const semServ = !p.servicos.length;
  async function compartilhar() {
    const url = linkAgenda(p!.slug);
    try { if (navigator.share) { await navigator.share({ title: p!.nome, url }); return; } } catch { return; }
    try { await navigator.clipboard.writeText(url); app.toast("Link copiado."); } catch { app.toast(url); }
  }
  async function marcarCliente() {
    if (!logado) { app.aviso("Crie uma conta para continuar", "Para marcar que é cliente deste profissional, crie sua conta grátis ou entre.", { icone: false, acao: { texto: "Criar conta / Entrar", href: "/entrar?volta=" + encodeURIComponent(location.pathname) } }); return; }
    setEnvCli(true);
    const { error } = await supa().from("vinculos").upsert({ fornecedor_id: p!.id, cliente_id: app.uid!, ativo: !souCli }, { onConflict: "cliente_id,fornecedor_id" });
    setEnvCli(false);
    if (error) { app.toast(msgErro(error)); return; }
    setSouCli(!souCli);
  }
  const svc = p.servicos.find((s) => s.id === svcId) || p.servicos[0];
  const free = svc && data ? slots(p, data, svc.duracao, oc) : [];
  const port = p.portfolio;
  const usados = (() => { const u = new Set(port.map((x) => x.categoria || "Sem categoria")); return [...p.port_cats.filter((c) => u.has(c)), ...(u.has("Sem categoria") ? ["Sem categoria"] : [])]; })();
  const vis = port.map((x) => ({ url: x.url, categoria: x.categoria || "Sem categoria" })).filter((x) => !portCat || x.categoria === portCat);
  const t = today();
  const maxMonth = iso(new Date(Number(t.slice(0, 4)), Number(t.slice(5, 7)) - 1 + 3, 1)).slice(0, 7);
  const irAba = (k: string) => router.replace(`/f/${p.slug}${k ? "?aba=" + k : ""}`, { scroll: false });
  const irServicos = () => router.push(`/f/${p.slug}?aba=servicos&novo=1`);
  const temMapa = p.geo_lat != null || !!p.maps_link;
  /** o profissional pode esconder o local e o contato da página (ele mesmo sempre vê) */
  const verLocal = dono || p.mostrar_local, verContato = dono || p.mostrar_contato;
  const online = aceitaOnline(p);
  const abaGestao = mine && ABAS_GESTAO.some(([k]) => k === aba) ? aba : "";
  const abas = mine && (
    <AbasRolaveis>{[["", "Minha página"] as [string, string], ...ABAS_GESTAO].map(([k, t]) =>
      <button key={k || "pagina"} className={abaGestao === k ? "on" : ""} onClick={() => irAba(k)}>{t}</button>)}</AbasRolaveis>
  );

  if (abaGestao) return (
    <>
      {abas}
      <AbaGestao p={p} aba={abaGestao} novo={sp.get("novo") === "1"} />
    </>
  );

  return (
    <>
      {mine ? abas : <Link href="/" className="muted" style={{ fontSize: ".9rem" }}>← Voltar à busca</Link>}
      {!logado && !semServ && online && <div className="aviso-visitante"><b>Agende online com {p.nome}.</b> Escolha o serviço e um horário livre. Para confirmar, é só entrar com sua conta Google, grátis.</div>}
      <div className="cover" style={coverStyle(p)} role="img" aria-label={`Capa de ${p.nome}`} />
      <div className="profile">
        <div className="stack">
          <div className="card stack phead">
            <div className="pavatar"><Avatar id={p.id} nome={p.nome} foto={p.foto} size={96} /></div>
            <div><h1 style={{ fontSize: "1.8rem" }}>{p.nome}</h1>
              {p.nota_qtd > 0 && <a href="#avaliacoes" style={{ display: "inline-block", marginTop: 4, color: "inherit", textDecoration: "none" }}><Estrelas media={p.nota_media} qtd={p.nota_qtd} /></a>}
              <div className="row" style={{ gap: 6, marginTop: 6 }}>{p.categorias.map((c) => <span key={c} className="chip cat">{c}</span>)}
                {!dono && <button className={"btn sm" + (souCli ? " souok" : "")} disabled={envCli} aria-pressed={souCli} onClick={marcarCliente}>{souCli ? "✓ Sou cliente" : "Se tornar cliente"}</button>}{dono && <span className="chip">Esta é a sua página</span>}
                {!dono && <button className="btn sm" onClick={compartilhar} title="Compartilhar esta página">Compartilhar</button>}</div></div>
            <p>{p.descricao}</p>
            <div className="stack" style={{ gap: 4, fontSize: ".92rem" }}>
              {logado
                ? <>{verLocal && p.endereco && <span><b>Local:</b> {p.endereco} · {p.cidade}/{p.uf}</span>}
                  {verContato && <span className="row" style={{ gap: 8 }}><span><b>Telefone:</b> {p.telefone}</span><WaBtn tel={p.telefone} msg={`Olá! Vi seu perfil no ${MARCA.nome} e gostaria de mais informações.`} /></span>}
                  {mine && (!p.mostrar_local || !p.mostrar_contato) && <span className="muted" style={{ fontSize: ".82rem" }}>Escondido para os clientes: {[!p.mostrar_local && "local", !p.mostrar_contato && "contato"].filter(Boolean).join(" e ")}. Mude em Perfil e Google.</span>}</>
                : <>{verLocal && p.tem_endereco && <span><b>Local:</b> {p.cidade}/{p.uf}</span>}
                  {verContato && <span className="row" style={{ gap: 8 }}><span><b>Telefone:</b> <span className="tapado">(••) • ••••-••••</span></span>
                    <button className="btn sm wa" onClick={pedirConta}><Ico svg={WALOGO} />WhatsApp</button></span>}
                  {(verContato || (verLocal && p.tem_endereco)) && <span className="muted" style={{ fontSize: ".82rem" }}>Entre na sua conta para ver {[verContato && "o telefone", verLocal && p.tem_endereco && "o endereço"].filter(Boolean).join(" e ")}.</span>}</>}
            </div>
            <div className="row">
              {!semServ && !semAgendar && <button className="btn primary" onClick={() => app.agendar({ fornecedorId: p.id })}><Ico svg={CALPLUS} />{mine ? "Agendar cliente" : "Agendar"}</button>}
              {temMapa && logado && verLocal && <a className="btn" href={mapsUrl(p)} target="_blank" rel="noopener"><Ico svg={PIN} />Como chegar</a>}
            </div>
          </div>

          {!dono && hist.length > 0 && <Barra titulo={`Meu histórico com ${p.nome}`} qtd={hist.length}>
            {hist.map((b) => <Ticket key={b.id} b={b} ctx="cliente" f={p} av={avs[b.id] || null}
              onAvaliou={(a) => setAvs((x) => { const n = { ...x }; if (a) n[b.id] = a as Avaliacao; else delete n[b.id]; return n; })} />)}</Barra>}

          <div className="card stack">
            <div className="secthead"><h2>Portfólio</h2>{mine && <Link className="btn sm" href={`/f/${p.slug}?aba=fotos`}>Gerenciar fotos</Link>}</div>
            {port.length > 0 && usados.length > 1 && (
              <div className="pchips"><button className={!portCat ? "on" : ""} onClick={() => setPortCat(null)}>Todas ({port.length})</button>
                {usados.map((c) => <button key={c} className={portCat === c ? "on" : ""} onClick={() => setPortCat(c)}>{c} ({port.filter((x) => (x.categoria || "Sem categoria") === c).length})</button>)}</div>
            )}
            {port.length
              ? <div className="port onerow">{vis.map((x, i) => <button key={i} onClick={() => app.verFoto(p, vis, i)} aria-label={`Ver foto ${i + 1}, ${x.categoria}`}><img src={x.url} alt={`${x.categoria} de ${p.nome}`} /><span className="ptag">{x.categoria}</span></button>)}</div>
              : <p className="muted">{mine ? "Você ainda não adicionou fotos. Mostre seus trabalhos para atrair clientes." : "Este profissional ainda não publicou fotos."}</p>}
          </div>

          <div className="card"><h2 style={{ marginBottom: 8 }}>Serviços e preços</h2>
            {semServ ? <p className="muted">{mine ? "Você ainda não cadastrou serviços." : "Nenhum serviço cadastrado ainda."}</p> : (
              <div className="svclist">{p.servicos.map((sv) => {
                const op = openSvc.has(sv.id); const comb = sv.a_combinar;
                return (
                  <div key={sv.id} className={`svcbar ${op ? "open" : ""}`}>
                    <div className="svchead">
                      <button className="svcname" aria-expanded={op} onClick={() => { const n = new Set(openSvc); if (op) n.delete(sv.id); else n.add(sv.id); setOpenSvc(n); }}>
                        <svg className="chev" width="12" height="12" viewBox="0 0 14 14" aria-hidden="true"><path d="M5 3l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg><span>{sv.nome}</span>
                      </button>
                      <span className="price">{precoTxt(sv)}</span>
                      {semAgendar ? null : mine
                        ? <button className="btn sm primary icon" onClick={() => app.agendar({ fornecedorId: p.id, servicoId: sv.id })} aria-label={`Agendar cliente em ${sv.nome}`} title="Agendar cliente"><Ico svg={CALPLUS} /></button>
                        : <button className="btn sm primary" onClick={() => app.agendar({ fornecedorId: p.id, servicoId: sv.id })}>Agendar</button>}
                    </div>
                    {op && <div className="svcdet">{sv.descricao && <span className="svcd">{sv.descricao}</span>}<span><b>Duração:</b> {durTxt(sv)}</span>
                      {comb ? <span><b>Confirmação:</b> pelo profissional, depois de combinar pelo WhatsApp</span> : PAGAMENTOS_ATIVOS && online && <span><b>Pagamento:</b> {pagTexto(p).replace("Confirmação", "confirmação")}</span>}
                      <span><b>Remarcação:</b> {p.rem_permite ? `até ${p.rem_horas}h antes` : "não permitida pelo app"}</span></div>}
                  </div>
                );
              })}</div>
            )}
          </div>

          <CartaoAvaliacoes fornecedorId={p.id} media={p.nota_media} qtd={p.nota_qtd} mine={mine} />
        </div>

        <aside className="stack">
          {dono && <CompartilharLink p={p} />}
          {semAgendar ? (
            <div className="card stack"><h3>Esta é a sua página</h3><p className="muted">Você está usando o app como cliente, então não aparece a opção de agendar aqui. Para agendar clientes, toque em <b>Usar como profissional</b> no topo.</p></div>
          ) : <>
          {!mine && !online ? (
            <div className="card stack"><h3>Agendamento</h3><p className="muted">Este profissional ainda não ativou o pagamento on-line. Por enquanto, os horários são combinados pelo WhatsApp.</p>
              {logado ? <WaBtn tel={p.telefone} msg={`Olá! Vi seu perfil no ${MARCA.nome} e gostaria de agendar um horário.`} /> : <button className="btn sm wa" onClick={pedirConta}><Ico svg={WALOGO} />WhatsApp</button>}</div>
          ) : semServ ? (
            <div className="card stack"><h3>Agenda</h3><p className="muted">{mine ? "Cadastre seu primeiro serviço para começar a receber agendamentos." : "Este profissional ainda não cadastrou serviços para agendamento."}</p>
              {mine && <button className="btn primary" onClick={irServicos}>+ Adicionar serviço</button>}</div>
          ) : (
            <div className="card stack"><h3>{mine ? "Agendar um cliente" : "Escolha um dia"}</h3>
              <label className="field"><span>Serviço</span>
                <select value={svc.id} onChange={(e) => setSvcId(e.target.value)}>{p.servicos.map((x) => <option key={x.id} value={x.id}>{x.nome} · {durTxt(x)}</option>)}</select></label>
              <CalendarioMes month={mes} setMonth={setMes} sel={data} onSel={setData} minMonth={t.slice(0, 7)} maxMonth={maxMonth}
                info={(ds) => { const open = isOpen(p, ds); const n = ds >= t && open ? slots(p, ds, svc.duracao, oc).length : 0; return { dis: ds < t || !open, livres: n, aberto: open }; }} />
              <div className="field"><span>{data === t ? "Hoje" : fmtDate(data)}</span>
                {free.length
                  ? <div className="slots">{free.map((h) => <button key={h} className="slot" onClick={() => app.agendar({ fornecedorId: p.id, data, hora: h })}>{h}</button>)}</div>
                  : <p className="muted" style={{ fontSize: ".88rem" }}>{isOpen(p, data) ? "Sem horários livres neste dia." : "Fechado neste dia."} Escolha outro dia com ponto verde.</p>}
              </div>
              {!mine && <p className="muted" style={{ fontSize: ".82rem" }}>{(PAGAMENTOS_ATIVOS ? pagTexto(p) + ". " : "") + remTexto(p) + "."}</p>}
            </div>
          )}
          </>}
          <details className="card hbar" ref={abrirNoPc}>
            <summary><span>Horário de atendimento</span><svg className="chev" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 5l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></summary>
            <div className="hours">{ORDEM.map((d) => { const h = p.horarios[String(d)]; return [
              <span key={"n" + d}>{DIAS_LONG[d]}</span>,
              <span key={"h" + d} className={`c ${h?.ativo ? "" : "muted"}`}>{h?.ativo ? <>{h.inicio} – {h.fim}{h.pausaIni && h.pausaFim && <span className="muted"> (pausa {h.pausaIni}–{h.pausaFim})</span>}</> : "Fechado"}</span>,
            ]; })}</div>
          </details>
        </aside>
      </div>
    </>
  );
}
