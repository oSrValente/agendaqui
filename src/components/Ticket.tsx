"use client";
import { useState } from "react";
import Link from "next/link";
import { useApp } from "./App";
import { Avatar, Ico, WaBtn, fmtDiaCurto } from "./ui";
import { GCAL } from "./icones";
import { rpc } from "@/lib/dados";
import { addDays, fmtDate, hhmm, msAte, today, toHM, toMin } from "@/lib/datas";
import { brl, digits, msgErro, precoTxt, waUrl } from "@/lib/formato";
import { MARCA } from "@/config/marca";
import { aCombinar, devolveAoCancelar, isPast, mapsUrl, podeRemarcar, statusReal, vivo } from "@/lib/regras";
import { PRAZO_MIN } from "@/lib/constantes";
import type { Avaliacao, AvaliacaoCliente, Fornecedor, Perfil, Reserva } from "@/lib/tipos";
import { EscolherEstrelas, Estrelas, Estrelinhas } from "./Estrelas";
import { PAGAMENTOS_ATIVOS } from "@/config/pagamentos";

/** reserva em forma de barra que expande */
export function Ticket({ b, ctx, f, cli, av, onAvaliou }: { b: Reserva; ctx: "cliente" | "fornecedor"; f?: Fornecedor; cli?: Perfil; av?: Avaliacao | AvaliacaoCliente | null; onAvaliou?: (a: Avaliacao | AvaliacaoCliente | null) => void }) {
  const app = useApp();
  const [nota, setNota] = useState(av?.nota || 0); const [coment, setComent] = useState((av && "comentario" in av && av.comentario) || "");
  const [editAv, setEditAv] = useState(false); const [envAv, setEnvAv] = useState(false);
  const [open, setOpen] = useState(false);
  const [confCancel, setConfCancel] = useState(false);
  const [env, setEnv] = useState(false);
  if (!f) return null;
  const past = isPast(b), st = statusReal(b);
  const cancel = st === "cancelada", expir = st === "expirada", pend = st === "pendente";
  const status = cancel ? <span className="chip bad">Cancelada</span> : expir ? <span className="chip bad">Expirada</span> : pend && !past ? <span className="chip warn">{aCombinar(b) ? "Aguardando confirmação" : PAGAMENTOS_ATIVOS ? "Aguardando pagamento" : "Aguardando confirmação"}</span> : past ? <span className="chip">Concluída</span> : <span className="chip ok">Confirmada</span>;
  const nomeCli = cli?.nome || b.avulso_nome || "Cliente";
  const tel = cli?.telefone || b.avulso_tel || "";
  const nome = ctx === "cliente" ? f.nome : nomeCli;
  const dot = cancel || expir ? "bad" : pend && !past ? "warn" : past ? "done" : "ok";
  const aberto = open || confCancel;
  // avaliar: cliente com cadastro, agendamento confirmado e horário já terminado
  const terminou = msAte(b.data, b.hora) + b.duracao * 60000 <= 0;
  const doCliente = ctx === "cliente";
  // o cliente avalia o profissional; o profissional avalia o cliente (anônimo, só estrelas)
  const podeAvaliar = !!onAvaliou && b.status === "ativa" && terminou && (doCliente
    ? b.cliente_id === app.uid && f.dono_id !== app.uid
    : f.dono_id === app.uid && !!b.cliente_id && b.cliente_id !== app.uid);
  const comentAv = (av && "comentario" in av && av.comentario) || "";
  // na barra fechada, o convite só aparece para atendimentos dos últimos 30 dias ainda sem nota
  const convidar = podeAvaliar && !av && b.data >= addDays(today(), -30);
  async function salvarAv() {
    if (!nota) { app.toast("Toque nas estrelas para dar a sua nota."); return; }
    setEnvAv(true);
    try {
      const a = doCliente ? await rpc<Avaliacao>("avaliar", { p_reserva: b.id, p_nota: nota, p_comentario: coment })
        : await rpc<AvaliacaoCliente>("avaliar_cliente", { p_reserva: b.id, p_nota: nota });
      onAvaliou!(a); setEditAv(false); app.toast(av ? "Avaliação atualizada." : "Obrigado pela avaliação!"); }
    catch (e) { app.toast(msgErro(e)); }
    finally { setEnvAv(false); }
  }
  async function apagarAv() {
    setEnvAv(true);
    try { await rpc(doCliente ? "apagar_avaliacao" : "apagar_avaliacao_cliente", { p_reserva: b.id }); onAvaliou!(null); setNota(0); setComent(""); setEditAv(false); app.toast("Avaliação apagada."); }
    catch (e) { app.toast(msgErro(e)); }
    finally { setEnvAv(false); }
  }
  const formAv = podeAvaliar && (!av || editAv) && (
    <div className="avaliar">
      <b>{av ? "Mudar a sua avaliação" : doCliente ? `Como foi o atendimento com ${f.nome}?` : `Como foi ${nomeCli.split(" ")[0]} como cliente?`}</b>
      <EscolherEstrelas valor={nota} onChange={setNota} />
      {!doCliente && <span className="muted" style={{ fontSize: ".82rem" }}>Pense em pontualidade, respeito e se avisou quando não pôde vir. A nota é anônima: o cliente e os outros profissionais veem só a média, nunca quem avaliou.</span>}
      {doCliente && <textarea value={coment} maxLength={600} onChange={(e) => setComent(e.target.value)} placeholder="Conte como foi (opcional). Seu primeiro nome e sua foto aparecem com a avaliação." />}
      <div className="row" style={{ gap: 6 }}>
        <button className="btn sm primary" disabled={envAv || !nota} onClick={salvarAv}>{av ? "Salvar" : "Enviar avaliação"}</button>
        {av && <button className="btn sm" onClick={() => { setEditAv(false); setNota(av.nota); setComent(comentAv); }}>Voltar</button>}
        {av && <button className="btn sm danger" disabled={envAv} onClick={apagarAv}>Apagar avaliação</button>}
      </div>
    </div>
  );
  const minhaAv = podeAvaliar && av && !editAv && (
    <div className="avaliar">
      <div className="row" style={{ gap: 8, justifyContent: "space-between" }}><span className="row" style={{ gap: 8 }}><b>Sua avaliação</b><Estrelinhas nota={av.nota} /></span>
        <button className="btn sm" onClick={() => { setNota(av.nota); setComent(comentAv); setEditAv(true); }}>Mudar</button></div>
      {comentAv && <span style={{ whiteSpace: "pre-line" }}>{comentAv}</span>}
    </div>
  );
  const gcal = b.status === "ativa" && !past && (ctx === "cliente" ? b.gcal_cliente : b.gcal_fornecedor);

  const exp = b.expira_em ? new Date(b.expira_em).getTime() : 0;
  let payLine: React.ReactNode = null;
  if (pend && aCombinar(b) && !past) payLine = <div style={{ fontSize: ".82rem", color: "var(--slot-ink)" }}>{ctx === "cliente" ? `${b.a_combinar ? "Preço" : "Tempo"} a combinar. O horário fica reservado até o profissional confirmar. Combine pelo WhatsApp.` : `${b.a_combinar ? "Preço" : "Tempo"} a combinar. Combine com o cliente e confirme o agendamento.`}</div>;
  else if (!PAGAMENTOS_ATIVOS) payLine = null; // pagamentos pausados: nada sobre pagamento
  else if (expir) payLine = <div className="muted" style={{ fontSize: ".82rem" }}>O pagamento não foi feito em {PRAZO_MIN} minutos e o horário foi liberado.</div>;
  else if (b.exigido > 0) {
    if (cancel && b.pago > 0) payLine = <div className="muted" style={{ fontSize: ".82rem" }}>{b.devolver
      ? (b.devolvido_em ? `Valor pago (${brl(b.pago)}) devolvido pelo Mercado Pago` : `Valor pago (${brl(b.pago)}) em devolução`)
      : `Cancelado em cima da hora: o valor pago (${brl(b.pago)}) ficou com o profissional`}</div>;
    else if (b.pago >= b.exigido) payLine = <div className="muted" style={{ fontSize: ".82rem" }}>Pago antecipado: {brl(b.pago)}{b.pago < b.preco && ` · restante ${brl(b.preco - b.pago)} no local`}</div>;
    else if (!cancel) { const falta = Math.max(0, Math.ceil((exp - Date.now()) / 60000)); payLine = <div style={{ fontSize: ".82rem", color: "var(--slot-ink)" }}>{b.exigido < b.preco ? "Sinal" : "Pagamento"} de {brl(b.exigido)} pendente · pague até <b>{hhmm(exp)}</b> (faltam {falta} min), senão o horário é liberado</div>; }
  }

  /** depois de cancelar ou confirmar, abre um aviso com o botão para avisar a outra pessoa no WhatsApp */
  async function acao(nomeRpc: string, msg: string, wa?: { titulo: string; tel: string; texto: string; botao: string; aviso: string }) {
    setEnv(true);
    try {
      await rpc(nomeRpc, { p_reserva: b.id }); setConfCancel(false); await app.recarregar();
      if (wa && digits(wa.tel).length >= 10) app.aviso(wa.titulo, wa.aviso, { acao: { texto: wa.botao, href: waUrl(wa.tel, wa.texto), wa: true } });
      else app.toast(msg);
    }
    catch (e) { app.toast(msgErro(e)); await app.recarregar(); }
    finally { setEnv(false); }
  }

  const waMsg = ctx === "cliente"
    ? `Olá! Tenho um horário marcado: ${b.servico}, ${fmtDate(b.data)} às ${b.hora}.`
    : `Olá, ${nomeCli.split(" ")[0]}! Aqui é ${f.nome}, sobre seu horário de ${b.servico} em ${fmtDate(b.data)} às ${b.hora}.`;
  const wa = <WaBtn tel={ctx === "cliente" ? f.telefone : tel} msg={waMsg} />;
  // pedido que o profissional precisa confirmar: o WhatsApp fica à vista, sem abrir o agendamento
  const combinarJa = pend && !past && aCombinar(b);
  // pedido pendente na agenda do profissional: o botão de agendar fica junto ao pedido, sem abrir
  const pedidoProf = ctx === "fornecedor" && pend && !past && vivo(b);
  const combMsg = ctx === "cliente"
    ? `Olá! Pedi um horário pelo app: ${b.servico}, ${fmtDate(b.data)} às ${b.hora}. Podemos combinar ${b.a_combinar && b.dur_a_combinar ? "o valor e o tempo" : b.a_combinar ? "o valor" : "o tempo"}?`
    : `Olá, ${nomeCli.split(" ")[0]}! Aqui é ${f.nome}, sobre o seu pedido de ${b.servico} em ${fmtDate(b.data)} às ${b.hora}.`;

  const primeiro = nomeCli.split(" ")[0];
  const quando = `${b.servico}, ${fmtDate(b.data)} às ${b.hora}`;
  // mensagens prontas para avisar a outra pessoa depois de cancelar ou confirmar
  const waCancelar = ctx === "cliente"
    ? { titulo: "Reserva cancelada", aviso: `O horário voltou a ficar livre. Avise ${f.nome} pelo WhatsApp.`, tel: f.telefone || "", botao: "Avisar o profissional no WhatsApp", texto: `Olá! Precisei cancelar o horário que marquei pelo ${MARCA.nome}: ${quando}. Desculpe o transtorno.` }
    : { titulo: "Reserva cancelada", aviso: "O horário voltou a ficar livre. Avise o cliente pelo WhatsApp.", tel, botao: "Avisar o cliente no WhatsApp", texto: `Olá, ${primeiro}! Aqui é ${f.nome}. Infelizmente precisei cancelar o seu horário de ${quando}. Se quiser, me chame por aqui para marcarmos outro.` };
  const waConfirmar = { titulo: "Agendamento confirmado", aviso: `${quando}. Avise o cliente pelo WhatsApp.`, tel, botao: "Avisar o cliente no WhatsApp", texto: `Olá, ${primeiro}! Aqui é ${f.nome}. Seu agendamento está confirmado: ${quando}. Qualquer dúvida, me chame por aqui.` };
  // lembrete: agendamento confirmado para amanhã, na agenda do profissional
  const amanha = ctx === "fornecedor" && b.status === "ativa" && !cancel && !expir && !pend && b.data === addDays(today(), 1);
  const lembrarMsg = `Olá, ${primeiro}! Aqui é ${f.nome}. Passando para lembrar do seu horário amanhã, ${fmtDate(b.data)} às ${b.hora}: ${b.servico}. Até lá!`;

  let actions: React.ReactNode = null; let remMsg: string | undefined;
  if (vivo(b) && !past) {
    if (confCancel) {
      const dev = devolveAoCancelar(b, f, ctx === "cliente" ? "cliente" : "fornecedor");
      const devTxt = b.pago > 0 && f.recebe_pix
        ? (dev ? (ctx === "cliente" ? ` Você recebe de volta ${brl(b.pago)}.` : ` O cliente recebe de volta ${brl(b.pago)}.`)
          : ` Faltam menos de ${f.rem_horas}h: o valor pago (${brl(b.pago)}) não é devolvido.`)
        : "";
      actions = <><span className="muted" style={{ fontSize: ".85rem" }}>Cancelar esta reserva?{devTxt}</span>
        <button className="btn sm danger solid" disabled={env} onClick={() => acao("cancelar_reserva", "Reserva cancelada. O horário voltou a ficar livre.", waCancelar)}>Sim, cancelar</button>
        <button className="btn sm" onClick={() => setConfCancel(false)}>Não</button></>;
    } else {
      const pr = ctx === "cliente" ? podeRemarcar(b, f) : { ok: true };
      if (!pr.ok) remMsg = pr.msg;
      actions = <>
        {PAGAMENTOS_ATIVOS && pend && ctx === "cliente" && !aCombinar(b) && <button className="btn sm primary" onClick={() => app.pagar(b, f)}>Pagar {brl(b.exigido)}</button>}
        {pend && ctx === "fornecedor" && (aCombinar(b)
          ? <button className="btn sm primary" onClick={() => app.agendar({ fornecedorId: f.id, reservaId: b.id, confirmar: true })}>Confirmar agendamento</button>
          : <button className="btn sm primary" disabled={env} onClick={() => acao("confirmar_pagamento", PAGAMENTOS_ATIVOS ? "Pagamento registrado e reserva confirmada." : "Reserva confirmada.", waConfirmar)}>{PAGAMENTOS_ATIVOS ? "Confirmar pagamento recebido" : "Confirmar agendamento"}</button>)}
        {pr.ok && <button className="btn sm" onClick={() => app.agendar({ fornecedorId: f.id, reservaId: b.id })}>Remarcar</button>}
        <button className="btn sm danger" onClick={() => setConfCancel(true)}>Cancelar</button>
        {ctx === "cliente" && (f.geo_lat != null || f.maps_link) && <a className="btn sm" href={mapsUrl(f)} target="_blank" rel="noopener">Como chegar</a>}
        
        {amanha && digits(tel).length >= 10 ? <WaBtn tel={tel} msg={lembrarMsg} texto="Lembrar no WhatsApp" /> : wa}
      </>;
    }
  } else if (ctx === "cliente") {
    actions = <><button className="btn sm" onClick={() => app.agendar({ fornecedorId: f.id, servicoId: b.servico_id || undefined })}>Agendar de novo</button>{wa}</>;
  }

  const who = ctx === "cliente"
    ? <Link href={`/f/${f.slug}`}>{f.nome}</Link>
    : <span className="row" style={{ gap: 6, flexWrap: "nowrap" }}>{cli && <Avatar id={cli.id} nome={cli.nome} foto={cli.foto} size={24} round />}
        <span><b>{nomeCli}</b>{cli?.nota_cliente && <> <Estrelas media={cli.nota_cliente.media} qtd={cli.nota_cliente.qtd} size={12} curto semNada /></>}{cli?.profissao && <span className="muted"> · {cli.profissao}</span>}{!cli && b.avulso_nome && <> <span className="chip">Sem cadastro</span></>}{tel && <span className="muted"> · {tel}</span>}</span></span>;

  return (
    <div className={`ticket ${cancel || expir ? "cancel" : ""} ${aberto ? "open" : ""}`}>
      <button className="tbar" onClick={() => { setOpen(!aberto); setConfCancel(false); }} aria-expanded={aberto} aria-label={`${fmtDate(b.data)}, ${b.hora}, ${ctx === "cliente" ? b.servico + ", " : ""}${nome}`}>
        <span className={`tdot ${dot}`} /><span className="tday">{fmtDiaCurto(b.data)}</span><span className="twho">{ctx === "cliente" ? <>{b.servico}<span className="muted"> · {f.nome}</span></> : nome}</span>
        <span className="ttime">{gcal && <span className="gcal" title="Na sua Google Agenda"><Ico svg={GCAL} /></span>}{b.hora}</span>
        <svg className="chev" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 5l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {combinarJa && !aberto && ctx === "cliente" && <div className="tcomb"><span>Aguardando o profissional confirmar.</span>
        <WaBtn tel={f.telefone} msg={combMsg} texto="Combinar pelo WhatsApp" /></div>}
      {amanha && !aberto && digits(tel).length >= 10 && <div className="tcomb"><span>É amanhã. Lembre o cliente.</span>
        <WaBtn tel={tel} msg={lembrarMsg} texto="Lembrar no WhatsApp" /></div>}
      {convidar && !aberto && <div className="tavaliar"><span className="muted">{doCliente ? "Como foi? Avalie o atendimento." : `Como foi ${nomeCli.split(" ")[0]}? Avalie o cliente.`}</span>
        <button className="btn sm primary" onClick={() => setOpen(true)}>★ Avaliar</button></div>}
      {pedidoProf && !aberto && <div className="tcomb"><span>{combinarJa ? "Pedido aguardando sua confirmação." : PAGAMENTOS_ATIVOS ? "Aguardando o pagamento do cliente." : "Pedido aguardando sua confirmação."}</span>
        <span className="row" style={{ gap: 6 }}>
          <button className="btn sm primary" onClick={() => app.agendar({ fornecedorId: f.id, reservaId: b.id, confirmar: true })}>Confirmar agendamento</button>
          {combinarJa && <WaBtn tel={tel} msg={combMsg} texto="Falar com o cliente" />}</span></div>}
      {aberto && (
        <div className="tdetail">
          <div className="row" style={{ justifyContent: "space-between" }}><span className="time">{b.hora} – {toHM(toMin(b.hora) + b.duracao)}</span>{status}</div>
          <div>{b.servico} · <span className="price">{precoTxt(b)}</span></div>
          {payLine}
          {remMsg && <div className="muted" style={{ fontSize: ".8rem" }}>{remMsg}</div>}
          <div style={{ fontSize: ".9rem" }}>{who}</div>
          {formAv}{minhaAv}
          {actions && <div className="row" style={{ gap: 6, marginTop: 2 }}>{actions}</div>}
        </div>
      )}
    </div>
  );
}
