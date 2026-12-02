"use client";
import { useEffect, useState } from "react";
import { useApp } from "./App";
import { CalendarioMes, Carregando } from "./ui";
import { fornecedorPorId, ocupados as buscarOcupados, perfisPorIds, reservasDoFornecedor, rpc } from "@/lib/dados";
import { addDays, fmtDate, iso, today } from "@/lib/datas";
import { brl, digits, fmtDur, msgErro, precoTxt, waUrl } from "@/lib/formato";
import { MARCA } from "@/config/marca";
import { exigido, isOpen, nextFree, slots } from "@/lib/regras";
import { PRAZO_MIN } from "@/lib/constantes";
import { supa } from "@/lib/supabase/client";
import type { Fornecedor, Ocupado, Perfil, Reserva } from "@/lib/tipos";

export type AgendarOpts = {
  fornecedorId: string; servicoId?: string; data?: string; hora?: string; reservaId?: string;
  clienteId?: string; avulso?: { nome: string; telefone: string };
};

export function ModalAgendar({ opts, fechar, abrirPagamento }: { opts: AgendarOpts; fechar: () => void; abrirPagamento: (r: Reserva, f: Fornecedor) => void }) {
  const app = useApp();
  const [f, setF] = useState<Fornecedor | null>(null);
  const [oc, setOc] = useState<Ocupado[]>([]);
  const [clientes, setClientes] = useState<Perfil[]>([]);
  const [servicoId, setServicoId] = useState<string>("");
  const [data, setData] = useState<string>("");
  const [mes, setMes] = useState<string>("");
  const [hora, setHora] = useState<string | null>(null);
  const [tipo, setTipo] = useState<"cadastrado" | "avulso">(opts.avulso ? "avulso" : "cadastrado");
  const [clienteId, setClienteId] = useState<string>(opts.clienteId || "");
  const [avNome, setAvNome] = useState(opts.avulso?.nome || "");
  const [avTel, setAvTel] = useState(opts.avulso?.telefone || "");
  const [enviando, setEnviando] = useState(false);
  const editar = !!opts.reservaId;

  async function recarregarOcupados(id: string) {
    setOc(await buscarOcupados([id], today(), addDays(today(), 120)));
  }

  useEffect(() => {
    (async () => {
      try {
        const forn = await fornecedorPorId(opts.fornecedorId);
        if (!forn) { app.toast("Profissional não encontrado."); fechar(); return; }
        const own = forn.dono_id === app.uid;
        if (!forn.servicos.length) { app.toast(own ? "Cadastre um serviço antes de agendar." : "Este profissional ainda não tem serviços para agendar."); fechar(); return; }
        const o = await buscarOcupados([forn.id], today(), addDays(today(), 120));
        let sid = opts.servicoId && forn.servicos.find((s) => s.id === opts.servicoId) ? opts.servicoId : forn.servicos[0].id;
        let d = opts.data || null, h = opts.hora || null;
        if (opts.reservaId) {
          const { data: r } = await supa().from("reservas").select("*").eq("id", opts.reservaId).maybeSingle();
          if (r) { if (r.servico_id && forn.servicos.find((s) => s.id === r.servico_id)) sid = r.servico_id; d = r.data; h = r.hora; }
        }
        const svc = forn.servicos.find((s) => s.id === sid)!;
        if (!d) { const n = nextFree(forn, svc.duracao, o); d = n ? n.date : today(); }
        if (own && !opts.reservaId) {
          const rs = await reservasDoFornecedor(forn.id);
          const mapa = await perfisPorIds(rs.map((r) => r.cliente_id || ""));
          const lista = Object.values(mapa).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
          setClientes(lista);
          if (!opts.clienteId && lista[0]) setClienteId(lista[0].id);
          if (!lista.length) setTipo("avulso");
        }
        setF(forn); setOc(o); setServicoId(sid); setData(d); setMes(d.slice(0, 7)); setHora(h);
      } catch (e) { app.toast(msgErro(e)); fechar(); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fundo = (e: React.MouseEvent) => { if (e.target === e.currentTarget) fechar(); };
  if (!f) return <div className="overlay" onClick={fundo}><div className="modal"><Carregando /></div></div>;

  const svc = f.servicos.find((s) => s.id === servicoId) || f.servicos[0];
  const own = f.dono_id === app.uid;
  const free = slots(f, data, svc.duracao, oc, opts.reservaId);
  const horaOk = hora && free.includes(hora) ? hora : null;
  const ex = own || svc.a_combinar ? 0 : exigido(f, svc.preco);
  const t = today();
  const maxMonth = iso(new Date(Number(t.slice(0, 4)), Number(t.slice(5, 7)) - 1 + 3, 1)).slice(0, 7);

  async function confirmar() {
    if (!f || !horaOk || enviando) return;
    if (own && !editar && tipo === "avulso" && !avNome.trim()) { app.toast("Informe o nome do cliente."); return; }
    if (own && !editar && tipo === "cadastrado" && !clienteId) { app.toast("Escolha o cliente."); return; }
    setEnviando(true);
    try {
      if (editar) {
        await rpc("remarcar_reserva", { p_reserva: opts.reservaId, p_servico: svc.id, p_data: data, p_hora: horaOk });
        fechar(); await app.recarregar();
        app.aviso("Reserva remarcada", `${svc.nome}, ${fmtDate(data)} às ${horaOk}.`);
        return;
      }
      const avulso = own && tipo === "avulso";
      const r = await rpc<Reserva>("criar_reserva", {
        p_fornecedor: f.id, p_servico: svc.id, p_data: data, p_hora: horaOk,
        p_cliente: own && !avulso ? clienteId : null,
        p_avulso_nome: avulso ? avNome.trim() : null, p_avulso_tel: avulso ? avTel.trim() : null,
      });
      await app.recarregar();
      if (r.status === "pendente" && r.a_combinar) {
        fechar();
        const msg = `Olá! Pedi um horário pelo ${MARCA.nome}: ${svc.nome}, ${fmtDate(data)} às ${horaOk}. Podemos combinar o valor?`;
        app.aviso("Pedido enviado", `${svc.nome} em ${fmtDate(data)} às ${horaOk}. O preço é a combinar: o horário fica reservado até ${f.nome} confirmar. Mande uma mensagem pelo WhatsApp para combinar o valor.`,
          digits(f.telefone).length >= 10 ? { acao: { texto: "Mandar mensagem no WhatsApp", href: waUrl(f.telefone, msg), wa: true } } : undefined);
      } else if (r.status === "pendente") { abrirPagamento({ ...r, exigido: Number(r.exigido), preco: Number(r.preco), pago: Number(r.pago) }, f); }
      else { fechar(); app.aviso("Agendamento confirmado", `${svc.nome} em ${fmtDate(data)} às ${horaOk}.`); }
    } catch (e) {
      app.toast(msgErro(e));
      await recarregarOcupados(f.id);
    } finally { setEnviando(false); }
  }

  return (
    <div className="overlay" onClick={fundo}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="mTitle">
        <div className="row" style={{ justifyContent: "space-between", flexWrap: "nowrap" }}>
          <div><div className="label">{f.nome}</div><h2 id="mTitle">{editar ? "Remarcar reserva" : own ? "Agendar um cliente" : "Novo agendamento"}</h2></div>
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
                  {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome} · {c.telefone}</option>)}
                </select>
              ) : <p className="muted" style={{ fontSize: ".85rem" }}>Os clientes que agendarem pelo app aparecem aqui. Por enquanto, use “Cliente sem cadastro”.</p>
            ) : (
              <>
                <div className="split">
                  <label className="field"><span>Nome do cliente</span><input value={avNome} onChange={(e) => setAvNome(e.target.value)} placeholder="Ex.: Rita Gomes" /></label>
                  <label className="field"><span>Telefone (opcional)</span><input inputMode="tel" value={avTel} onChange={(e) => setAvTel(e.target.value)} placeholder="(85) 9 0000-0000" /></label>
                </div>
                <p className="muted" style={{ fontSize: ".8rem" }}>A reserva fica só na sua agenda. Se a pessoa criar conta depois com esse telefone, ela passa a ver o horário.</p>
              </>
            )}
          </>
        )}

        <label className="field"><span>Serviço</span>
          <select value={svc.id} onChange={(e) => { setServicoId(e.target.value); setHora(null); }}>
            {f.servicos.map((s) => <option key={s.id} value={s.id}>{s.nome} · {fmtDur(s.duracao)} · {precoTxt(s)}</option>)}
          </select>
        </label>

        <CalendarioMes month={mes} setMonth={setMes} sel={data} minMonth={t.slice(0, 7)} maxMonth={maxMonth}
          onSel={(d) => { setData(d); setHora(null); }}
          info={(ds) => { const open = isOpen(f, ds); const n = ds >= t && open ? slots(f, ds, svc.duracao, oc, opts.reservaId).length : 0; return { dis: ds < t || !open, livres: n, aberto: open }; }} />

        <div className="field"><span>Horários livres em {fmtDate(data)}</span>
          {free.length
            ? <div className="slots">{free.map((x) => <button key={x} className={`slot ${x === horaOk ? "sel" : ""}`} onClick={() => setHora(x)}>{x}</button>)}</div>
            : <p className="muted">{isOpen(f, data) ? "Sem horários livres neste dia." : "Fechado neste dia."} Escolha outro dia no calendário.</p>}
        </div>

        <div className="card" style={{ background: "var(--surface-2)", border: 0, padding: 12 }}>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span>{svc.nome}{horaOk && <> · <b>{fmtDate(data)}, {horaOk}</b></>}</span><b className="price">{precoTxt(svc)}</b>
          </div>
        </div>
        {svc.a_combinar && !own && !editar && (
          <div className="payinfo"><span>O preço deste serviço é <b>a combinar</b>. O horário fica reservado até o profissional confirmar. Depois de pedir, mande uma mensagem pelo WhatsApp para combinar o valor.</span></div>
        )}
        {ex > 0 && !editar && (
          <div className="payinfo"><span>
            {f.pag_modo === "integral"
              ? <>Este profissional confirma o horário após o pagamento integral de <b>{brl(ex)}</b>.</>
              : <>Este profissional confirma o horário após um sinal de <b>{brl(ex)}</b> ({f.pag_percentual}%). O restante é pago no local.</>}
            {" "}Você terá {PRAZO_MIN} minutos para pagar.
          </span></div>
        )}
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <button className="btn" onClick={fechar}>Voltar</button>
          <button className="btn primary" onClick={confirmar} disabled={!horaOk || enviando}>
            {enviando ? "Salvando…" : editar ? "Salvar novo horário" : ex > 0 ? "Reservar e pagar" : svc.a_combinar && !own ? "Pedir horário" : "Confirmar agendamento"}
          </button>
        </div>
      </div>
    </div>
  );
}
