"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { supa } from "@/lib/supabase/client";
import type { Fornecedor, Perfil, PerfilPrivado, Reserva, Tema } from "@/lib/tipos";
import { fornecedorPorId } from "@/lib/dados";
import { msgErro } from "@/lib/formato";
import { definirPixSimulado } from "@/lib/regras";
import { ModalAgendar, type AgendarOpts } from "./ModalAgendar";
import { ModalPagar } from "./ModalPagar";
import { Lightbox } from "./Lightbox";
import { PAGAMENTOS_ATIVOS } from "@/config/pagamentos";

type Sessao = {
  carregando: boolean;
  uid: string | null;
  email: string | null;
  perfil: Perfil | null;
  privado: PerfilPrivado | null;
  fornecedor: Fornecedor | null;
  /** entrou (ex.: com Google) mas ainda não tem perfil */
  precisaCompletar: boolean;
};

export type AvisoExtra = { acao?: { texto: string; href: string; wa?: boolean }; icone?: boolean };

type Ctx = Sessao & {
  modo: "cliente" | "fornecedor";
  modoCliente: boolean;
  setModo: (m: "cliente" | "fornecedor") => void;
  tema: Tema;
  setTema: (t: Tema) => void;
  versao: number;
  tick: number;
  recarregar: () => Promise<void>;
  toast: (m: string) => void;
  /** janela de aviso; `acao` mostra um botão extra (link) e `icone` false tira o sinal de ok */
  aviso: (titulo: string, texto: string, extra?: AvisoExtra) => void;
  agendar: (o: AgendarOpts) => void;
  pagar: (r: Reserva, f?: Fornecedor) => void;
  verFoto: (f: Fornecedor, fotos: { url: string; categoria: string }[], i: number) => void;
  sair: () => Promise<void>;
};

const AppCtx = createContext<Ctx | null>(null);
export const useApp = () => useContext(AppCtx)!;

function aplicarTema(t: Tema) {
  const r = document.documentElement;
  if (t === "claro") r.setAttribute("data-theme", "light");
  else if (t === "escuro") r.setAttribute("data-theme", "dark");
  else r.removeAttribute("data-theme");
}
const ler = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const gravar = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* sem armazenamento */ } };
const apagar = (k: string) => { try { localStorage.removeItem(k); } catch { /* sem armazenamento */ } };
/** agendamento escolhido antes de entrar na conta: reabre sozinho quando a pessoa volta (vale por 2 horas) */
const PENDENTE = "agendarPendente";
function lerPendente(): { o: AgendarOpts; em: number; pag: string } | null {
  try { const x = JSON.parse(ler(PENDENTE) || "null"); return x && Date.now() - x.em < 2 * 3600e3 ? x : null; } catch { return null; }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const router = useRouter(); const pathname = usePathname();
  const [s, setS] = useState<Sessao>({ carregando: true, uid: null, email: null, perfil: null, privado: null, fornecedor: null, precisaCompletar: false });
  const [modo, setModoSt] = useState<"cliente" | "fornecedor">("fornecedor");
  const [temaVisitante, setTemaVisitante] = useState<Tema>("claro");
  const [versao, setVersao] = useState(0);
  const [tick, setTick] = useState(0);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [avisoSt, setAviso] = useState<{ titulo: string; texto: string; extra?: AvisoExtra } | null>(null);
  const [agendarSt, setAgendar] = useState<AgendarOpts | null>(null);
  /** fila: outros agendamentos para pagar em seguida (quando agendou vários de uma vez) */
  const [pagarSt, setPagar] = useState<{ r: Reserva; f: Fornecedor; fila?: Reserva[] } | null>(null);
  const [fotoSt, setFoto] = useState<{ f: Fornecedor; fotos: { url: string; categoria: string }[]; i: number } | null>(null);
  const toastT = useRef<ReturnType<typeof setTimeout> | null>(null);

  const toast = useCallback((m: string) => {
    setToastMsg(m); if (toastT.current) clearTimeout(toastT.current);
    toastT.current = setTimeout(() => setToastMsg(null), 3500);
  }, []);
  const aviso = useCallback((titulo: string, texto: string, extra?: AvisoExtra) => { setToastMsg(null); setAviso({ titulo, texto, extra }); }, []);

  const carregar = useCallback(async () => {
    const { data: cfg } = await supa().from("config").select("valor").eq("chave", "pagamento_simulado").maybeSingle();
    if (cfg) definirPixSimulado(cfg.valor !== false && cfg.valor !== "false");
    const { data: { user } } = await supa().auth.getUser();
    if (!user) { setS({ carregando: false, uid: null, email: null, perfil: null, privado: null, fornecedor: null, precisaCompletar: false }); return; }
    const [p, pv, f] = await Promise.all([
      supa().from("perfis").select("*").eq("id", user.id).maybeSingle(),
      supa().from("perfis_privados").select("*").eq("id", user.id).maybeSingle(),
      supa().from("fornecedores").select("id").eq("dono_id", user.id).maybeSingle(),
    ]);
    const forn = f.data ? await fornecedorPorId(f.data.id) : null;
    setS({ carregando: false, uid: user.id, email: user.email || null, perfil: (p.data as Perfil) || null, privado: (pv.data as PerfilPrivado) || null, fornecedor: forn, precisaCompletar: !p.data });
  }, []);

  useEffect(() => {
    const m = ler("modo"); if (m === "cliente" || m === "fornecedor") setModoSt(m);
    const t = ler("tema"); if (t === "auto" || t === "claro" || t === "escuro") setTemaVisitante(t);
    carregar();
    const { data: sub } = supa().auth.onAuthStateChange((ev: string) => { if (ev === "SIGNED_IN" || ev === "SIGNED_OUT" || ev === "USER_UPDATED") carregar(); });
    const iv = setInterval(() => setTick((x) => x + 1), 30000);
    return () => { sub.subscription.unsubscribe(); clearInterval(iv); };
  }, [carregar]);

  const tema: Tema = s.perfil?.tema || temaVisitante;
  useEffect(() => { aplicarTema(tema); }, [tema]);

  const setTema = useCallback(async (t: Tema) => {
    aplicarTema(t); gravar("tema", t); setTemaVisitante(t);
    if (s.perfil) {
      setS((x) => (x.perfil ? { ...x, perfil: { ...x.perfil, tema: t } } : x));
      const { error } = await supa().from("perfis").update({ tema: t }).eq("id", s.perfil.id);
      if (error) toast(msgErro(error));
    }
    toast(t === "auto" ? "Tema automático, igual ao do seu aparelho." : t === "claro" ? "Tema claro." : "Tema escuro.");
  }, [s.perfil, toast]);

  const setModo = useCallback((m: "cliente" | "fornecedor") => { setModoSt(m); gravar("modo", m); }, []);
  const recarregar = useCallback(async () => { await carregar(); setVersao((v) => v + 1); }, [carregar]);

  const agendar = useCallback((o: AgendarOpts) => {
    const volta = encodeURIComponent(location.pathname + location.search);
    if (!s.uid || s.precisaCompletar) gravar(PENDENTE, JSON.stringify({ o, em: Date.now(), pag: location.pathname }));
    if (!s.uid) { router.push("/entrar?aba=criar&motivo=agendar&volta=" + volta); return; }
    if (s.precisaCompletar) { router.push("/entrar?completar=1&motivo=agendar&volta=" + volta); return; }
    setFoto(null); setPagar(null); setAgendar(o);
  }, [s.uid, s.precisaCompletar, router, toast]);

  // voltou da criação da conta: abre o agendamento que a pessoa tinha escolhido
  useEffect(() => {
    if (s.carregando || !s.uid || !s.perfil || pathname.startsWith("/entrar")) return;
    const x = lerPendente(); if (!x) { apagar(PENDENTE); return; }
    if (x.pag !== pathname) return;
    apagar(PENDENTE); setFoto(null); setPagar(null); setAgendar(x.o);
  }, [s.carregando, s.uid, s.perfil, pathname]);

  const pagar = useCallback(async (r: Reserva, f?: Fornecedor) => {
    const forn = f || (await fornecedorPorId(r.fornecedor_id));
    if (forn) { setAgendar(null); setPagar({ r, f: forn }); }
  }, []);

  const sair = useCallback(async () => {
    await supa().auth.signOut();
    router.push("/");
    toast("Você saiu da sua conta.");
  }, [router, toast]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (avisoSt) { setAviso(null); return; }
      setAgendar(null); setPagar(null); setFoto(null);
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [avisoSt]);

  // ao entrar numa caixa de texto (clicando ou com Tab), seleciona todo o texto dela
  useEffect(() => {
    const TIPOS = /^(text|search|email|tel|url|number|password)$/;
    const ok = (t: EventTarget | null): t is HTMLInputElement | HTMLTextAreaElement =>
      (t instanceof HTMLInputElement && TIPOS.test(t.type) && !t.readOnly) || (t instanceof HTMLTextAreaElement && !t.readOnly);
    let alvo: HTMLInputElement | HTMLTextAreaElement | null = null;
    const foco = (e: FocusEvent) => { if (!ok(e.target)) return; const el = e.target; alvo = el; setTimeout(() => { try { el.select(); } catch { /* tipo sem seleção */ } }, 0); };
    const solta = (e: MouseEvent) => { if (alvo && e.target === alvo) { e.preventDefault(); try { alvo.select(); } catch { /* */ } } alvo = null; };
    document.addEventListener("focusin", foco); document.addEventListener("mouseup", solta);
    return () => { document.removeEventListener("focusin", foco); document.removeEventListener("mouseup", solta); };
  }, []);

  // caixa de data: ao clicar em qualquer ponto dela, já abre o calendário
  useEffect(() => {
    const clique = (e: MouseEvent) => {
      const t = e.target;
      if (t instanceof HTMLInputElement && /^(date|time|month)$/.test(t.type) && !t.readOnly && !t.disabled) { try { t.showPicker(); } catch { /* navegador sem suporte */ } }
    };
    document.addEventListener("click", clique);
    return () => document.removeEventListener("click", clique);
  }, []);

  const modoCliente = !s.fornecedor || modo === "cliente";
  const valor = useMemo<Ctx>(() => ({
    ...s, modo, modoCliente, setModo, tema, setTema, versao, tick, recarregar, toast, aviso, agendar,
    pagar, verFoto: (f, fotos, i) => setFoto({ f, fotos, i }), sair,
  }), [s, modo, modoCliente, setModo, tema, setTema, versao, tick, recarregar, toast, aviso, agendar, pagar, sair]);

  return (
    <AppCtx.Provider value={valor}>
      {children}
      {agendarSt && <ModalAgendar opts={agendarSt} fechar={() => setAgendar(null)} abrirPagamento={(rs, f) => { setAgendar(null); setPagar({ r: rs[0], f, fila: rs.slice(1) }); }} />}
      {pagarSt && PAGAMENTOS_ATIVOS && <ModalPagar key={pagarSt.r.id} r={pagarSt.r} f={pagarSt.f} restam={pagarSt.fila?.length || 0}
        fechar={() => setPagar(pagarSt.fila?.length ? { r: pagarSt.fila[0], f: pagarSt.f, fila: pagarSt.fila.slice(1) } : null)} />}
      {fotoSt && <Lightbox {...fotoSt} setI={(i) => setFoto({ ...fotoSt, i })} fechar={() => setFoto(null)} />}
      {avisoSt && (
        <div className="overlay" onClick={(e) => { if (e.target === e.currentTarget) setAviso(null); }}>
          <div className="modal aviso" role="alertdialog" aria-modal="true" aria-labelledby="avTitle" aria-describedby="avText">
            {avisoSt.extra?.icone !== false && <div className="avok" aria-hidden="true"><svg width="28" height="28" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg></div>}
            <h2 id="avTitle">{avisoSt.titulo}</h2><p id="avText">{avisoSt.texto}</p>
            {avisoSt.extra?.acao
              ? <div className="row" style={{ justifyContent: "center" }}>
                  <a className={"btn primary" + (avisoSt.extra.acao.wa ? " wa" : "")} href={avisoSt.extra.acao.href} autoFocus onClick={() => setAviso(null)} {...(avisoSt.extra.acao.wa ? { target: "_blank", rel: "noopener" } : {})}>{avisoSt.extra.acao.texto}</a>
                  <button className="btn" onClick={() => setAviso(null)}>Agora não</button></div>
              : <button className="btn primary" autoFocus onClick={() => setAviso(null)}>OK</button>}
          </div>
        </div>
      )}
      {toastMsg && <div className="toast" role="status">{toastMsg}</div>}
    </AppCtx.Provider>
  );
}
