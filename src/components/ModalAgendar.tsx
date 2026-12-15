"use client";
import { useEffect, useState } from "react";
import { useApp } from "./App";
import { CalendarioMes, Carregando } from "./ui";
import { fornecedorPorId, ocupados as buscarOcupados, perfisPorIds, reservasDoFornecedor, rpc } from "@/lib/dados";
import { addDays, fmtDate, fmtDateM, iso, today, toHM, toMin } from "@/lib/datas";
import { brl, digits, durTxt, fmtDur, mascaraTel, msgErro, precoTxt, waUrl } from "@/lib/formato";
import { MARCA } from "@/config/marca";
import { aCombinar, aceitaOnline, exigido, isOpen, nextFree, servicoMaisCurto, slots } from "@/lib/regras";
import { PRAZO_MIN } from "@/lib/constantes";
import { supa } from "@/lib/supabase/client";
import type { Fornecedor, Ocupado, Perfil, Reserva } from "@/lib/tipos";
import { PAGAMENTOS_ATIVOS } from "@/config/pagamentos";

const num = (r: Reserva): Reserva => ({ ...r, exigido: Number(r.exigido), preco: Number(r.preco), pago: Number(r.pago) });

export type AgendarOpts = {
  fornecedorId: string; servicoId?: string; data?: string; hora?: string; reservaId?: string;
  clienteId?: string; avulso?: { nome: string; telefone: string };
  /** pedido pendente: o profissional confirma, altera ou cancela */
  confirmar?: boolean;
};

export function ModalAgendar({ opts, fechar, abrirPagamento }: { opts: AgendarOpts; fechar: () => void; abrirPagamento: (rs: Reserva[], f: Fornecedor) => void }) {
  const app = useApp();
  const [f, setF] = useState<Fornecedor | null>(null);
  const [oc, setOc] = useState<Ocupado[]>([]);
  const [clientes, setClientes] = useState<Perfil[]>([]);
  const [servicoId, setServicoId] = useState<string>("");
  /** serviços a mais no mesmo agendamento */
  const [extras, setExtras] = useState<string[]>([]);
  /** quantidade de cada serviço escolhido (padrão 1) */
  const [qtd, setQtd] = useState<Record<string, number>>({});
  const [data, setData] = useState<string>("");
  const [mes, setMes] = useState<string>("");
  const [hora, setHora] = useState<string | null>(null);
  /** vários serviços (ou quantidade maior que 1): um horário para cada unidade */
  const [tempos, setTempos] = useState<Record<string, { data: string; hora: string }>>({});
  const [ativo, setAtivo] = useState<string | null>(null);
  const [tipo, setTipo] = useState<"cadastrado" | "avulso">(opts.avulso ? "avulso" : "cadastrado");
  const [clienteId, setClienteId] = useState<string>(opts.clienteId || "");
  const [avNome, setAvNome] = useState(opts.avulso?.nome || "");
  const [avTel, setAvTel] = useState(opts.avulso?.telefone || "");
  const [enviando, setEnviando] = useState(false);
  /** como estava antes de remarcar (para a mensagem) */
  const [antes, setAntes] = useState<{ data: string; hora: string; tel: string; nome: string } | null>(null);
  const editar = !!opts.reservaId;
  const confirmando = editar && !!opts.confirmar;
  const [original, setOriginal] = useState("");
  const [confCancel, setConfCancel] = useState(false);

  async function recarregarOcupados(id: string) {
    setOc(await buscarOcupados([id], today(), addDays(today(), 120)));
  }

  useEffect(() => {
    (async () => {
      try {
        const forn = await fornecedorPorId(opts.fornecedorId);
        if (!forn) { app.toast("Profissional não encontrado."); fechar(); return; }
        const own = forn.dono_id === app.uid;
        if (!own && !aceitaOnline(forn)) {
          fechar();
          const msg = `Olá! Vi seu perfil no ${MARCA.nome} e gostaria de agendar um horário.`;
          app.aviso("Agendamento pelo WhatsApp", `${forn.nome} ainda não ativou o pagamento on-line, então por enquanto marca os horários pelo WhatsApp. Toque no botão para conversar e combinar o seu.`,
            digits(forn.telefone).length >= 10 ? { icone: false, acao: { texto: "Abrir conversa no WhatsApp", href: waUrl(forn.telefone, msg), wa: true } } : { icone: false });
          return;
        }
        if (!forn.servicos.length) { app.toast(own ? "Cadastre um serviço antes de agendar." : "Este profissional ainda não tem serviços para agendar."); fechar(); return; }
        const o = await buscarOcupados([forn.id], today(), addDays(today(), 120));
        // só vem com serviço escolhido quando a pessoa tocou num serviço ou horário específico
        let sid = opts.servicoId && forn.servicos.find((s) => s.id === opts.servicoId) ? opts.servicoId : "";
        let d = opts.data || null, h = opts.hora || null;
        if (opts.reservaId) {
          const { data: r } = await supa().from("reservas").select("*").eq("id", opts.reservaId).maybeSingle();
          if (r) {
            if (r.servico_id && forn.servicos.find((s) => s.id === r.servico_id)) sid = r.servico_id; d = r.data; h = r.hora;
            let tel = "", nome = "";
            if (forn.dono_id === app.uid) {
              const cli = r.cliente_id ? (await perfisPorIds([r.cliente_id]))[r.cliente_id] : undefined;
              tel = cli?.telefone || r.avulso_tel || ""; nome = cli?.nome || r.avulso_nome || "";
            }
            setAntes({ data: r.data, hora: r.hora, tel, nome });
            const itens = (r.itens || []) as { id: string; qtd?: number }[];
            const ids = itens.map((x) => x.id).filter((x) => x !== sid && forn.servicos.some((s) => s.id === x));
            setExtras(ids);
            setQtd(Object.fromEntries(itens.map((x) => [x.id, Math.max(1, x.qtd || 1)])));
            setOriginal(JSON.stringify([r.data, r.hora, (itens.length ? itens : [{ id: sid }]).flatMap((x) => Array(Math.max(1, x.qtd || 1)).fill(x.id))]));
          }
        }
        const svc = forn.servicos.find((s) => s.id === sid) || servicoMaisCurto(forn);
        if (!d) { const n = nextFree(forn, svc.duracao, o); d = n ? n.date : today(); }
        if (own && !opts.reservaId) {
          const rs = await reservasDoFornecedor(forn.id);
          const { data: v } = await supa().from("vinculos").select("cliente_id").eq("fornecedor_id", forn.id);
          const mapa = await perfisPorIds([...rs.map((r) => r.cliente_id || ""), ...(v || []).map((x: { cliente_id: string }) => x.cliente_id)]);
          const { data: rm } = await supa().from("clientes_removidos").select("chave").eq("fornecedor_id", forn.id);
          const fora = new Set((rm || []).map((x: { chave: string }) => x.chave));
          const lista = Object.values(mapa).filter((c) => !fora.has("c:" + c.id)).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
          setClientes(lista);
          if (!lista.length) setTipo("avulso");
        }
        setF(forn); setOc(o); setServicoId(sid); setData(d); setMes(d.slice(0, 7)); setHora(h);
      } catch (e) { app.toast(msgErro(e)); fechar(); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fundo = (e: React.MouseEvent) => { if (e.target === e.currentTarget) fechar(); };
  if (!f) return <div className="overlay" onClick={fundo}><div className="modal"><Carregando /></div></div>;

  const escolhido = f.servicos.find((s) => s.id === servicoId);
  const svc = escolhido || f.servicos[0];
  const own = f.dono_id === app.uid;
  // serviço principal + extras: soma duração e preço
  const escolhidos = [svc, ...extras.map((id) => f.servicos.find((s) => s.id === id)).filter((s): s is NonNullable<typeof s> => !!s && s.id !== svc.id)];
  const q = (id: string) => Math.max(1, qtd[id] || 1);
  const dur = escolhidos.reduce((a, s) => a + s.duracao * q(s.id), 0);
  const total = { preco: escolhidos.reduce((a, s) => a + (s.a_combinar ? 0 : s.preco * q(s.id)), 0), a_combinar: escolhidos.some((s) => s.a_combinar), duracao: dur, dur_a_combinar: escolhidos.some((s) => s.dur_a_combinar) };
  /** só o preço a combinar (serviços antigos) deixa de cobrar antes; duração a combinar paga normalmente */
  const combinar = total.a_combinar;
  const nomes = escolhidos.map((s) => (q(s.id) > 1 ? `${q(s.id)}x ` : "") + s.nome).join(" + ");
  // a quantidade vai para o banco repetindo o serviço na lista
  const lista = escolhidos.flatMap((s) => Array(q(s.id)).fill(s.id) as string[]);
  const mudaQtd = (id: string, d: number) => { const qn = { ...qtd, [id]: Math.min(10, Math.max(1, q(id) + d)) }; setQtd(qn); manterTempos(escolhidos.map((x) => x.id), qn); };
  const Qtd = ({ id }: { id: string }) => (
    <span className="qtd" role="group" aria-label="Quantidade"><button type="button" className="btn sm" aria-label="Menos" disabled={q(id) <= 1} onClick={() => mudaQtd(id, -1)}>−</button><b aria-live="polite">{q(id)}</b><button type="button" className="btn sm" aria-label="Mais" disabled={q(id) >= 10} onClick={() => mudaQtd(id, 1)}>+</button></span>);
  // cada unidade de serviço ganha o seu próprio horário (só ao agendar; remarcar continua junto)
  const unidades = !editar && escolhido ? escolhidos.flatMap((s) => Array.from({ length: q(s.id) }, (_, n) => ({ k: `${s.id}#${n}`, s, n }))) : [];
  const multi = unidades.length > 1;
  const uAtiva = multi ? unidades.find((u) => u.k === ativo) || unidades.find((u) => !tempos[u.k]) || unidades[0] : null;
  const durSlot = uAtiva ? uAtiva.s.duracao : escolhido ? dur : servicoMaisCurto(f).duracao;
  // os horários já escolhidos para as outras unidades contam como ocupados
  const ocX: Ocupado[] = uAtiva ? [...oc, ...unidades.filter((u) => u.k !== uAtiva.k && tempos[u.k]).map((u) => ({ reserva_id: "x" + u.k, fornecedor_id: f.id, data: tempos[u.k].data, hora: tempos[u.k].hora, duracao: u.s.duracao }))] : oc;
  const free = slots(f, data, durSlot, ocX, opts.reservaId);
  const horaOk = escolhido && hora && free.includes(hora) ? hora : null;
  /** sem serviço ainda: o horário tocado no calendário fica marcado e é usado quando o serviço for adicionado */
  const selHora = uAtiva ? (tempos[uAtiva.k]?.data === data ? tempos[uAtiva.k].hora : null) : hora && free.includes(hora) ? hora : null;
  const horaNaoCabe = !multi && !!escolhido && !!hora && !free.includes(hora);
  const prontos = multi && unidades.every((u) => tempos[u.k]);
  // vários serviços: os horários já marcados neste dia aparecem selecionados na grade junto com os livres
  const marcados = multi ? unidades.filter((u) => tempos[u.k]?.data === data).map((u) => ({ h: tempos[u.k].hora, u })) : [];
  const grade = [...new Set([...free, ...marcados.map((m) => m.h)])].sort();
  const escolherHora = (x: string) => {
    if (!uAtiva) { setHora(x); return; }
    const novo = { ...tempos, [uAtiva.k]: { data, hora: x } }; setTempos(novo);
    const prox = unidades.find((u) => u.k !== uAtiva.k && !novo[u.k]); setAtivo(prox ? prox.k : uAtiva.k);
  };
  const nomeU = (u: { s: { id: string; nome: string }; n: number }) => u.s.nome + (q(u.s.id) > 1 ? ` (${u.n + 1}º)` : "");
  const ex = own || combinar ? 0 : exigido(f, total.preco);
  const outros = escolhido ? f.servicos.filter((s) => !escolhidos.some((x) => x.id === s.id)) : f.servicos;
  /** um só botão "Adicionar serviço": o primeiro vira o principal, os outros entram como extras */
  /** passa o horário já escolhido de um jeito (um horário só) para o outro (um horário por serviço) sem perder nada */
  const manterTempos = (novosIds: string[], qn: Record<string, number> = qtd) => {
    const ks = novosIds.flatMap((id) => Array.from({ length: Math.max(1, qn[id] || 1) }, (_, n) => `${id}#${n}`));
    const vaiMulti = !editar && ks.length > 1;
    if (vaiMulti) {
      const nv: typeof tempos = {};
      ks.forEach((k) => { if (tempos[k]) nv[k] = tempos[k]; });
      // o horário único que já estava escolhido fica com o primeiro serviço
      if (!multi && hora && ks[0] && !nv[ks[0]]) nv[ks[0]] = { data, hora };
      setTempos(nv); setAtivo(null);
    } else {
      // voltou para um horário só: usa o horário do serviço que ficou
      if (multi && ks[0] && tempos[ks[0]]) { setData(tempos[ks[0]].data); setMes(tempos[ks[0]].data.slice(0, 7)); setHora(tempos[ks[0]].hora); }
      setTempos({}); setAtivo(null);
    }
  };
  const adicionar = (id: string) => {
    if (!escolhido) { setServicoId(id); manterTempos([id]); }
    else { setExtras([...extras, id]); manterTempos([...escolhidos.map((x) => x.id), id]); }
  };
  const tirar = (id: string, i: number) => {
    const resto = escolhidos.map((x) => x.id).filter((x) => x !== id);
    if (i === 0) { const [prim, ...r] = resto; setServicoId(prim || ""); setExtras(r); }
    else setExtras(extras.filter((x) => x !== id));
    manterTempos(resto);
  };
  const t = today();
  const maxMonth = iso(new Date(Number(t.slice(0, 4)), Number(t.slice(5, 7)) - 1 + 3, 1)).slice(0, 7);

  /** profissional agendou: botão para avisar o cliente no WhatsApp com a mensagem pronta */
  function avisoProf(titulo: string, oque: string) {
    if (!f) return;
    const cli = tipo === "cadastrado" ? clientes.find((c) => c.id === clienteId) : undefined;
    const tel = cli?.telefone || (tipo === "avulso" ? avTel : "");
    const nome = (cli?.nome || (tipo === "avulso" ? avNome : "")).trim().split(" ")[0];
    const msg = `Olá${nome ? ", " + nome : ""}! Aqui é ${f.nome}. Seu horário está agendado: ${oque}. Qualquer dúvida, me chame por aqui.`;
    app.aviso(titulo, `${oque}.`, digits(tel).length >= 10
      ? { acao: { texto: "Avisar o cliente no WhatsApp", href: waUrl(tel, msg), wa: true } }
      : { acao: { texto: "Abrir o WhatsApp", href: `https://wa.me/?text=${encodeURIComponent(msg)}`, wa: true } });
  }

  async function cancelarPedido() {
    if (!f || enviando) return;
    setEnviando(true);
    try {
      await rpc("cancelar_reserva", { p_reserva: opts.reservaId });
      fechar(); await app.recarregar();
      const nome = antes?.nome ? ", " + antes.nome.split(" ")[0] : "";
      const msg = `Olá${nome}! Aqui é ${f.nome}. Infelizmente não vou conseguir atender o seu pedido de ${nomes}${antes ? ` em ${fmtDate(antes.data)} às ${antes.hora}` : ""}. Se quiser, me chame por aqui para marcarmos outro horário.`;
      app.aviso("Agendamento cancelado", "O horário voltou a ficar livre. Avise o cliente pelo WhatsApp.",
        antes && digits(antes.tel).length >= 10 ? { acao: { texto: "Avisar o cliente no WhatsApp", href: waUrl(antes.tel, msg), wa: true } } : undefined);
    } catch (e) { app.toast(msgErro(e)); setEnviando(false); }
  }

  async function confirmar() {
    if (multi) { await confirmarVarios(); return; }
    if (!f || !horaOk || enviando) return;
    if (own && !editar && tipo === "avulso" && !avNome.trim()) { app.toast("Informe o nome do cliente."); return; }
    if (own && !editar && tipo === "cadastrado" && !clienteId) { app.toast("Escolha o cliente."); return; }
    if (!escolhido) { app.toast("Escolha o serviço."); return; }
    setEnviando(true);
    try {
      if (confirmando) {
        // só remarca se o profissional mudou dia, hora ou serviços; depois confirma
        const mudou = JSON.stringify([data, horaOk, lista]) !== original;
        if (mudou) await rpc("remarcar_reserva", { p_reserva: opts.reservaId, p_servico: svc.id, p_data: data, p_hora: horaOk, p_extras: lista.slice(1) });
        await rpc("confirmar_pagamento", { p_reserva: opts.reservaId });
        fechar(); await app.recarregar();
        const nome = antes?.nome ? ", " + antes.nome.split(" ")[0] : "";
        const msg = `Olá${nome}! Aqui é ${f.nome}. Seu agendamento está confirmado: ${nomes}, ${fmtDate(data)} às ${horaOk}. Qualquer dúvida, me chame por aqui.`;
        app.aviso("Agendamento confirmado", `${nomes}, ${fmtDateM(data)} às ${horaOk}. Avise o cliente pelo WhatsApp.`,
          antes && digits(antes.tel).length >= 10 ? { acao: { texto: "Avisar o cliente no WhatsApp", href: waUrl(antes.tel, msg), wa: true } } : undefined);
        return;
      }
      if (editar) {
        await rpc("remarcar_reserva", { p_reserva: opts.reservaId, p_servico: svc.id, p_data: data, p_hora: horaOk, p_extras: lista.slice(1) });
        fechar(); await app.recarregar();
        // avisa a outra pessoa pelo WhatsApp, com a mensagem pronta
        const de = antes ? `${fmtDate(antes.data)} às ${antes.hora}` : "";
        if (own) {
          const msg = `Olá${antes?.nome ? ", " + antes.nome.split(" ")[0] : ""}! Aqui é ${f.nome}. Precisei remarcar seu horário de ${nomes}${de ? ` de ${de}` : ""} para ${fmtDate(data)} às ${horaOk}. Qualquer dúvida, me chame por aqui.`;
          app.aviso("Reserva remarcada", `${nomes}, ${fmtDateM(data)} às ${horaOk}. Avise o cliente pelo WhatsApp.`,
            antes && digits(antes.tel).length >= 10 ? { acao: { texto: "Avisar o cliente no WhatsApp", href: waUrl(antes.tel, msg), wa: true } } : undefined);
        } else {
          const msg = `Olá! Remarquei pelo ${MARCA.nome} meu horário de ${nomes}${de ? ` de ${de}` : ""} para ${fmtDate(data)} às ${horaOk}.`;
          app.aviso("Reserva remarcada", `${nomes}, ${fmtDateM(data)} às ${horaOk}. Avise ${f.nome} pelo WhatsApp.`,
            digits(f.telefone).length >= 10 ? { acao: { texto: "Avisar o profissional no WhatsApp", href: waUrl(f.telefone, msg), wa: true } } : undefined);
        }
        return;
      }
      const avulso = own && tipo === "avulso";
      const r = await rpc<Reserva>("criar_reserva", {
        p_fornecedor: f.id, p_servico: svc.id, p_data: data, p_hora: horaOk, p_extras: lista.slice(1),
        p_cliente: own && !avulso ? clienteId : null,
        p_avulso_nome: avulso ? avNome.trim() : null, p_avulso_tel: avulso ? avTel.trim() : null,
      });
      await app.recarregar();
      if (r.status === "pendente" && aCombinar(r)) {
        fechar();
        const msg = `Olá! Pedi um horário pelo ${MARCA.nome}: ${nomes}, ${fmtDate(data)} às ${horaOk}. Podemos combinar ${total.a_combinar && total.dur_a_combinar ? "o valor e o tempo" : total.a_combinar ? "o valor" : "o tempo"}?`;
        app.aviso("Pedido enviado", `${nomes} em ${fmtDate(data)} às ${horaOk}. O horário fica reservado até ${f.nome} confirmar. Mande uma mensagem pelo WhatsApp para combinar ${total.a_combinar ? "o valor" : "o tempo"}.`,
          digits(f.telefone).length >= 10 ? { acao: { texto: "Mandar mensagem no WhatsApp", href: waUrl(f.telefone, msg), wa: true } } : undefined);
      } else if (r.status === "pendente" && PAGAMENTOS_ATIVOS) { abrirPagamento([num(r)], f); }
      else if (own) { fechar(); avisoProf("Agendamento confirmado", `${nomes} em ${fmtDate(data)} às ${horaOk}`); }
      else {
        fechar();
        const pedido = r.status === "pendente";
        const msg = `Olá! ${pedido ? "Pedi" : "Agendei"} um horário pelo ${MARCA.nome}: ${nomes}, ${fmtDate(data)} às ${horaOk}.${pedido ? " Fico no aguardo da sua confirmação." : " Até lá!"}`;
        app.aviso(pedido ? "Pedido enviado" : "Agendamento confirmado", `${nomes} em ${fmtDate(data)} às ${horaOk}.${pedido ? ` O horário fica reservado até ${f.nome} confirmar.` : ""} Avise ${f.nome} pelo WhatsApp.`,
          digits(f.telefone).length >= 10 ? { acao: { texto: "Avisar o profissional no WhatsApp", href: waUrl(f.telefone, msg), wa: true } } : undefined);
      }
    } catch (e) {
      app.toast(msgErro(e));
      await recarregarOcupados(f.id);
    } finally { setEnviando(false); }
  }

  /** cria um agendamento para cada unidade, cada um no horário escolhido */
  async function confirmarVarios() {
    if (!f || !prontos || enviando) return;
    if (own && tipo === "avulso" && !avNome.trim()) { app.toast("Informe o nome do cliente."); return; }
    if (own && tipo === "cadastrado" && !clienteId) { app.toast("Escolha o cliente."); return; }
    const avulso = own && tipo === "avulso";
    const ordem = unidades.slice().sort((a, b) => (tempos[a.k].data + tempos[a.k].hora).localeCompare(tempos[b.k].data + tempos[b.k].hora));
    const feitos: Reserva[] = [];
    setEnviando(true);
    try {
      for (const u of ordem) {
        const tm = tempos[u.k];
        const r = await rpc<Reserva>("criar_reserva", {
          p_fornecedor: f.id, p_servico: u.s.id, p_data: tm.data, p_hora: tm.hora, p_extras: [],
          p_cliente: own && !avulso ? clienteId : null,
          p_avulso_nome: avulso ? avNome.trim() : null, p_avulso_tel: avulso ? avTel.trim() : null,
        });
        feitos.push(num(r));
      }
    } catch (e) {
      setEnviando(false);
      if (!feitos.length) { app.toast(msgErro(e)); await recarregarOcupados(f.id); return; }
      fechar(); await app.recarregar();
      app.aviso("Alguns horários não foram agendados", `${feitos.length} de ${ordem.length} foram agendados: ${feitos.map((r) => `${r.servico} em ${fmtDate(r.data)} às ${r.hora}`).join("; ")}. O restante não deu certo: ${msgErro(e)}`);
      return;
    }
    setEnviando(false);
    await app.recarregar();
    const lista = feitos.map((r) => `${r.servico} em ${fmtDate(r.data)} às ${r.hora}`).join("; ");
    const pagar = feitos.filter((r) => r.status === "pendente" && !aCombinar(r));
    const pedidos = feitos.filter((r) => r.status === "pendente" && aCombinar(r));
    if (own) { fechar(); avisoProf("Agendamentos confirmados", lista); return; }
    if (pagar.length && PAGAMENTOS_ATIVOS) { abrirPagamento(pagar, f); return; }
    fechar();
    if (pedidos.length) {
      const msg = `Olá! Pedi horários pelo ${MARCA.nome}: ${lista}. Podemos combinar os detalhes?`;
      app.aviso("Pedido enviado", `${lista}. Os horários ficam reservados até ${f.nome} confirmar. Mande uma mensagem pelo WhatsApp para combinar.`,
        digits(f.telefone).length >= 10 ? { acao: { texto: "Mandar mensagem no WhatsApp", href: waUrl(f.telefone, msg), wa: true } } : undefined);
    } else {
      const msg = `Olá! Agendei pelo ${MARCA.nome}: ${lista}. Até lá!`;
      app.aviso("Agendamentos confirmados", `${lista}. Avise ${f.nome} pelo WhatsApp.`,
        digits(f.telefone).length >= 10 ? { acao: { texto: "Avisar o profissional no WhatsApp", href: waUrl(f.telefone, msg), wa: true } } : undefined);
    }
  }

  return (
    <div className="overlay" onClick={fundo}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="mTitle">
        <div className="row" style={{ justifyContent: "space-between", flexWrap: "nowrap" }}>
          <div>{!editar && <div className="label">{f.nome}</div>}<h2 id="mTitle">{confirmando ? "Confirmar agendamento" : editar ? "Remarcar reserva" : own ? "Agendar um cliente" : "Novo agendamento"}</h2>
            {editar && antes && <div className="rmcli">{own ? <>Cliente: <b>{antes.nome || "Cliente"}</b></> : <b>{f.nome}</b>}<div className="muted">{confirmando ? "Pedido para" : "Horário atual:"} {fmtDate(antes.data)} às {antes.hora}</div>
              {confirmando && <div className="muted" style={{ fontSize: ".82rem" }}>Confira os dados. Se quiser, troque o serviço, o dia ou o horário antes de confirmar.</div>}</div>}</div>
          <button className="btn sm" onClick={fechar} aria-label="Fechar">✕</button>
        </div>

        {own && !editar && (
          <>
            <div className="field"><span>Cliente</span>
              <div className="seg">
                <label className={tipo === "cadastrado" ? "on" : ""}><input type="radio" name="m-tipo" checked={tipo === "cadastrado"} onChange={() => setTipo("cadastrado")} />Cliente cadastrado</label>
                <label className={tipo === "avulso" ? "on" : ""}><input type="radio" name="m-tipo" checked={tipo === "avulso"} onChange={() => setTipo("avulso")} />Cliente sem cadastro</label>
              </div>
            </div>
            {tipo === "cadastrado" ? (
              clientes.length ? (
                <select aria-label="Cliente cadastrado" value={clienteId} onChange={(e) => setClienteId(e.target.value)}>
                  <option value="" disabled>Escolha o cliente</option>
                  {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
              ) : <p className="muted" style={{ fontSize: ".85rem" }}>Os clientes que agendarem pelo app aparecem aqui. Por enquanto, use “Cliente sem cadastro”.</p>
            ) : (
              <>
                <div className="split">
                  <label className="field"><span>Nome do cliente</span><input value={avNome} onChange={(e) => setAvNome(e.target.value)} placeholder="Ex.: Rita Gomes" /></label>
                  <label className="field"><span>Telefone (opcional)</span><input inputMode="tel" value={avTel} onChange={(e) => setAvTel(mascaraTel(e.target.value))} placeholder="(85) 9 0000-0000" /></label>
                </div>
                <p className="muted" style={{ fontSize: ".8rem" }}>A reserva fica só na sua agenda. Se a pessoa criar conta depois com esse telefone, ela passa a ver o horário.</p>
              </>
            )}
          </>
        )}

        <div className="field"><span>{escolhidos.length > 1 && escolhido ? "Serviços" : "Serviço"}</span>
        {escolhido && escolhidos.map((s, i) => (
          <div key={s.id} className="svcitem">
            <div className="svcinfo"><b>{s.nome}</b> <span className="muted">· {durTxt(s)} · {precoTxt(s)}</span>
              {s.descricao && <div className="muted svcd" style={{ fontSize: ".82rem" }}>{s.descricao}</div>}</div>
            <span className="svcctl"><Qtd id={s.id} /><button type="button" className="btn sm" aria-label={`Tirar ${s.nome}`} onClick={() => tirar(s.id, i)}>✕</button></span>
          </div>))}
        {outros.length > 0 && (
          <label className="selbtn"><span>+ Adicionar serviço</span>
          <select aria-label="Adicionar serviço" value="" onChange={(e) => { if (e.target.value) adicionar(e.target.value); }}>
            <option value="" disabled>Adicionar serviço</option>
            {outros.map((s) => <option key={s.id} value={s.id}>{s.nome} · {durTxt(s)} · {precoTxt(s)}</option>)}
          </select></label>
        )}</div>
        {!escolhido && <p className="muted" style={{ fontSize: ".88rem", margin: 0 }}>{hora ? <>Dia e horário escolhidos: <b>{fmtDate(data)}, {hora}</b>. Agora adicione o serviço.</> : "Adicione o serviço. Você já pode escolher o dia e o horário abaixo."}</p>}

        <CalendarioMes month={mes} setMonth={setMes} sel={data} minMonth={t.slice(0, 7)} maxMonth={maxMonth}
          onSel={(d) => { setData(d); setHora(null); }}
          info={(ds) => { const open = isOpen(f, ds); const n = ds >= t && open ? slots(f, ds, durSlot, ocX, opts.reservaId).length : 0; return { dis: ds < t || !open, livres: n, aberto: open }; }} />

        {multi && <div className="field"><span>Um horário para cada serviço</span>
          <div className="unids">{unidades.map((u, i) => { const tm = tempos[u.k]; return (
            <button key={u.k} type="button" className={"unid" + (u.k === uAtiva?.k ? " on" : "") + (tm ? " ok" : "")} aria-pressed={u.k === uAtiva?.k}
              onClick={() => { setAtivo(u.k); if (tm) { setData(tm.data); setMes(tm.data.slice(0, 7)); } }}>
              <span>{i + 1}. {nomeU(u)} <small className="muted">· {fmtDur(u.s.duracao)}</small></span>
              <b>{tm ? `${fmtDate(tm.data)}, ${tm.hora}` : u.k === uAtiva?.k ? "Escolha abaixo" : "Sem horário"}</b></button>); })}</div>
          <small className="muted" style={{ textTransform: "none", letterSpacing: 0, fontWeight: 400 }}>Toque em {unidades.length} horários na grade, um para cada serviço (o número mostra qual é qual). Toque de novo num horário para desmarcar.</small></div>}

        <div className="field"><span>{uAtiva ? `Horários para ${nomeU(uAtiva)} em ${fmtDate(data)}` : `Horários livres em ${fmtDate(data)}`}</span>
          {grade.length
            ? <div className="slots">{grade.map((x) => { const m = marcados.find((y) => y.h === x); const n = m ? unidades.findIndex((u) => u.k === m.u.k) + 1 : 0;
                return <button key={x} className={`slot ${x === selHora || m ? "sel" : ""}`} aria-pressed={!!m} title={m ? `${nomeU(m.u)}: toque para desmarcar` : undefined}
                  onClick={() => { if (m) { const nv = { ...tempos }; delete nv[m.u.k]; setTempos(nv); setAtivo(m.u.k); } else escolherHora(x); }}>{x}{n > 0 && <sup className="slotn">{n}</sup>}</button>; })}</div>
            : <p className="muted">{isOpen(f, data) ? "Sem horários livres neste dia." : "Fechado neste dia."} Escolha outro dia no calendário.</p>}
          {horaNaoCabe && <p className="muted" style={{ fontSize: ".82rem", margin: 0 }}>O horário {hora} não cabe com {escolhidos.length > 1 ? "esses serviços" : "esse serviço"} neste dia. Escolha outro horário.</p>}
        </div>

        {escolhido && <>
        <div className="card" style={{ background: "var(--surface-2)", border: 0, padding: 12 }}>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span>{nomes}{!multi && horaOk && <> · <b>{fmtDate(data)}, {horaOk} às {toHM(toMin(horaOk) + dur)}</b></>}</span><b className="price">{precoTxt(total)}{total.a_combinar && total.preco > 0 ? " + " + brl(total.preco) : ""}</b>
          </div>
          {multi && unidades.some((u) => tempos[u.k]) && <ul className="resumo">{unidades.filter((u) => tempos[u.k]).sort((a, b) => (tempos[a.k].data + tempos[a.k].hora).localeCompare(tempos[b.k].data + tempos[b.k].hora)).map((u) =>
            <li key={u.k}>{nomeU(u)}: <b>{fmtDate(tempos[u.k].data)}, {tempos[u.k].hora} às {toHM(toMin(tempos[u.k].hora) + u.s.duracao)}</b></li>)}</ul>}
          {(escolhidos.length > 1 || q(svc.id) > 1) && <div className="muted" style={{ fontSize: ".82rem" }}>{multi ? `${unidades.length} agendamentos, um em cada horário escolhido.` : `Tempo total: ${total.dur_a_combinar ? `a combinar (reserva ${fmtDur(dur)})` : fmtDur(dur)}`}</div>}
        </div></>}
        {escolhido && combinar && !own && !editar && (
          <div className="payinfo"><span>{total.a_combinar && total.dur_a_combinar ? <>O preço e o tempo são <b>a combinar</b>.</> : total.a_combinar ? <>O preço é <b>a combinar</b>.</> : <>O tempo do serviço é <b>a combinar</b>.</>} O horário fica reservado até o profissional confirmar. Depois de pedir, mande uma mensagem pelo WhatsApp para combinar.</span></div>
        )}
        {escolhido && ex > 0 && !editar && PAGAMENTOS_ATIVOS && (
          <div className="payinfo"><span>
            {f.pag_modo === "integral"
              ? <>Este profissional confirma o horário após o pagamento integral de <b>{brl(ex)}</b>.</>
              : <>Este profissional confirma o horário após um sinal de <b>{brl(ex)}</b> ({f.pag_percentual}%). O restante é pago no local.</>}
            {" "}Você terá {PRAZO_MIN} minutos para pagar.
          </span></div>
        )}
        {confirmando && (confCancel
          ? <div className="row" style={{ justifyContent: "flex-end", gap: 6 }}><span className="muted" style={{ fontSize: ".85rem" }}>Cancelar este pedido?</span>
              <button className="btn sm danger solid" disabled={enviando} onClick={cancelarPedido}>Sim, cancelar</button>
              <button className="btn sm" onClick={() => setConfCancel(false)}>Não</button></div>
          : <div className="row" style={{ justifyContent: "flex-start" }}><button className="btn danger" onClick={() => setConfCancel(true)}>Cancelar agendamento</button></div>)}
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <button className="btn" onClick={fechar}>Voltar</button>
          <button className="btn primary" onClick={confirmar} disabled={(multi ? !prontos : !horaOk) || enviando}>
            {enviando ? "Salvando…" : !escolhido ? "Adicione o serviço" : multi && !prontos ? `Escolha os horários (${unidades.filter((u) => tempos[u.k]).length}/${unidades.length})` : confirmando ? "Confirmar agendamento" : editar ? "Salvar novo horário" : ex > 0 ? "Reservar e pagar" : combinar && !own ? "Pedir horário" : "Confirmar agendamento"}
          </button>
        </div>
      </div>
    </div>
  );
}
