"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useApp } from "@/components/App";
import { Carregando, Ico } from "@/components/ui";
import { ALOGO, GLOGO } from "@/components/icones";
import { rpc } from "@/lib/dados";
import { today } from "@/lib/datas";
import { buscaGoogle, cnpjValido, cpfValido, digits, emailValido, mascaraCPF, mascaraTel, msgErro } from "@/lib/formato";
import { CATS, LOGIN_APPLE, LOGIN_GOOGLE, MAPSRE, UFN } from "@/lib/constantes";
import { useCidades } from "@/lib/cidades";
import { supa } from "@/lib/supabase/client";
import { caminhoSeguro } from "@/lib/volta";

export default function Page() { return <Suspense fallback={<Carregando />}><Entrar /></Suspense>; }

type Form = { tipo: "cliente" | "prof"; nome: string; prof: string; email: string; senha: string; tel: string; cpf: string; nasc: string; uf: string; cidade: string; neg: string; cat: string; end: string; maps: string };
const vazio: Form = { tipo: "cliente", nome: "", prof: "", email: "", senha: "", tel: "", cpf: "", nasc: "", uf: "CE", cidade: "", neg: "", cat: CATS[0], end: "", maps: "" };

function Entrar() {
  const app = useApp(); const router = useRouter(); const sp = useSearchParams();
  const completar = sp.get("completar") === "1";
  /** só caminhos do próprio site (o servidor confere de novo em /auth/callback) */
  const volta = caminhoSeguro(sp.get("volta"), "") || null;
  /** veio do botão Agendar de um profissional */
  const paraAgendar = sp.get("motivo") === "agendar" && !!volta;
  /** leva o "volta" junto quando a página troca (ex.: Google -> completar cadastro) */
  const comVolta = (u: string) => u + (volta ? "&volta=" + encodeURIComponent(volta) + (paraAgendar ? "&motivo=agendar" : "") : "");
  const [aba, setAba] = useState<"criar" | "entrar">(sp.get("aba") === "criar" && !sp.get("pronto") ? "criar" : "entrar");
  const [metodo, setMetodo] = useState<null | "email">(completar ? "email" : null);
  const [f, setF] = useState<Form>(vazio);
  const [erros, setErros] = useState<string[]>(sp.get("erro") === "link" ? ["O link expirou ou já foi usado. Entre com e-mail e senha, ou peça outro link."] : []);
  const [env, setEnv] = useState(false);
  const [enviado, setEnviado] = useState<string | null>(null);
  const entrou = useRef(false);
  /** acabou de criar conta de profissional: vai direto ligar o Mercado Pago */
  const novoProf = useRef(false);
  const cidades = useCidades();

  // depois do login com Google: preenche o nome que veio da conta
  useEffect(() => {
    if (!completar) return;
    supa().auth.getUser().then(({ data }: { data: { user: { user_metadata?: Record<string, unknown> } | null } }) => {
      const m = (data.user?.user_metadata || {}) as Record<string, string>;
      const nome = m.full_name || m.name || "";
      if (nome) setF((x) => (x.nome ? x : { ...x, nome }));
    });
  }, [completar]);

  // depois de entrar, vai para a agenda certa
  useEffect(() => {
    if (app.carregando || !app.uid) return;
    if (!app.perfil) { if (!completar) router.replace(comVolta("/entrar?completar=1")); return; }
    if (completar || entrou.current || sp.get("pronto")) {
      const forn = app.fornecedor;
      if (forn && !forn.recebe_pix && (novoProf.current || sp.get("mp") === "1")) {
        novoProf.current = false; entrou.current = false;
        app.toast("Conta criada. Agora ligue sua conta Mercado Pago para receber dos clientes.");
        window.location.href = "/api/mp/conectar?volta=" + encodeURIComponent(`/f/${forn.slug}?aba=perfil`);
        return;
      }
      router.replace(volta ? volta : app.fornecedor ? "/painel" : "/agenda");
      if (entrou.current) app.toast("Bem-vindo(a), " + app.perfil.nome.split(" ")[0] + ".");
      entrou.current = false;
    }
  }, [app.carregando, app.uid, app.perfil, app.fornecedor, completar, volta, router, sp, app]);

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: k === "cpf" ? mascaraCPF(e.target.value) : k === "tel" ? mascaraTel(e.target.value) : e.target.value });

  async function social(p: "google" | "apple") {
    const { error } = await supa().auth.signInWithOAuth({ provider: p, options: { redirectTo: location.origin + "/auth/callback?next=" + encodeURIComponent(comVolta("/entrar?pronto=1")) } });
    if (error) setErros([msgErro(error)]);
  }

  function validar(): string[] {
    const er: string[] = [];
    if (!f.nome.trim() || f.nome.trim().split(/\s+/).length < 2) er.push("Informe o nome completo.");
    if (!completar) {
      if (!emailValido(f.email.trim())) er.push("Digite um e-mail válido.");
      if (f.senha.length < 6) er.push("A senha precisa ter pelo menos 6 caracteres.");
    }
    if (digits(f.tel).length < 10 || digits(f.tel).length > 11) er.push("Digite o telefone com DDD.");
    const cnpj = digits(f.cpf).length === 14;
    if (cnpj ? !cnpjValido(f.cpf) : !cpfValido(f.cpf)) er.push(cnpj ? "CNPJ inválido. Confira os números." : "CPF ou CNPJ inválido. Confira os números.");
    if (!f.nasc && !cnpj) er.push("Informe a data de nascimento.");
    if (!f.cidade) er.push("Escolha a sua cidade.");
    if (f.tipo === "prof" && !f.neg.trim()) er.push("Informe o nome do negócio.");
    if (f.tipo === "prof" && f.maps.trim() && !MAPSRE.test(f.maps.trim())) er.push("O link do Google Maps precisa começar com https://maps.app.goo.gl ou https://www.google.com/maps.");
    return er;
  }

  async function criarConta() {
    const er = validar(); if (er.length) { setErros(er); return; }
    setEnv(true); setErros([]);
    try {
      const email = completar ? "" : f.email.trim().toLowerCase();
      const cf = await rpc<string[]>("verificar_cadastro", { p_email: email, p_tel: f.tel, p_cpf: f.cpf });
      if (cf.length) { setErros(cf); return; }
      const meta = { tipo: f.tipo, nome: f.nome.trim(), profissao: f.prof.trim(), telefone: f.tel.trim(), cpf: digits(f.cpf), nascimento: f.nasc, uf: f.uf, cidade: f.cidade,
        negocio: f.tipo === "prof" ? f.neg.trim() : "", categoria: f.cat, endereco: f.end.trim(), maps_link: f.maps.trim() };
      if (f.tipo === "prof") novoProf.current = true;
      if (completar) {
        await rpc("completar_cadastro", { m: meta });
        await app.recarregar();
        return;
      }
      const { data, error } = await supa().auth.signUp({ email, password: f.senha, options: { data: meta, emailRedirectTo: location.origin + "/auth/callback?next=" + encodeURIComponent(comVolta("/entrar?pronto=1" + (f.tipo === "prof" ? "&mp=1" : ""))) } });
      if (error) throw error;
      if (data.session) {
        entrou.current = true; await app.recarregar();
        app.toast("Conta criada. " + (paraAgendar ? "Agora é só confirmar o seu horário." : f.tipo === "prof" ? "Agora complete seus serviços, horários e fotos." : "Agora é só buscar um profissional."));
      } else setEnviado(email);
    } catch (e) { setErros([msgErro(e)]); } finally { setEnv(false); }
  }

  async function entrar() {
    const email = f.email.trim().toLowerCase();
    if (!emailValido(email) || !f.senha) { setErros(["Digite o e-mail e a senha."]); return; }
    setEnv(true); setErros([]);
    const { error } = await supa().auth.signInWithPassword({ email, password: f.senha });
    setEnv(false);
    if (error) { setErros([msgErro(error)]); return; }
    entrou.current = true; await app.recarregar();
  }

  async function esqueci() {
    const email = f.email.trim().toLowerCase();
    if (!emailValido(email)) { setErros(["Digite seu e-mail no campo acima e toque de novo em Esqueci minha senha."]); return; }
    setEnv(true);
    const { error } = await supa().auth.resetPasswordForEmail(email, { redirectTo: location.origin + "/auth/callback?next=/nova-senha" });
    setEnv(false);
    if (error) setErros([msgErro(error)]); else { setErros([]); setEnviado(email); }
  }

  const errBox = erros.length > 0 && <div className="errbox" role="alert">{erros.map((e) => <div key={e}>{e}</div>)}</div>;
  const metodos = (verbo: string) => (
    <div className="stack" style={{ gap: 8 }}>
      {LOGIN_GOOGLE && <button className="btn auth google" onClick={() => social("google")}><Ico svg={GLOGO} />{verbo} com Google</button>}
      {/* Apple: pronto no código, aparece quando NEXT_PUBLIC_LOGIN_APPLE=1 */}
      {LOGIN_APPLE && <button className="btn auth apple" onClick={() => social("apple")}><Ico svg={ALOGO} />{verbo} com Apple</button>}
      <button className="btn auth" onClick={() => { setMetodo("email"); setErros([]); }}>{aba === "criar" ? "Criar com e-mail e senha" : "Entrar com e-mail e senha"}</button>
    </div>
  );
  const trocarAba = (a: "criar" | "entrar") => { setAba(a); setMetodo(null); setErros([]); setEnviado(null); };

  if (app.carregando) return <Carregando />;
  if (app.uid && app.perfil && !completar) return <Carregando texto="Abrindo sua agenda…" />;

  let body: React.ReactNode;
  if (enviado) {
    body = <><h2>Confira seu e-mail</h2>
      <div className="okbox">{aba === "criar"
        ? <>Se <b>{enviado}</b> ainda não tiver conta, enviamos um link para confirmar. Abra o e-mail e toque no link. Se você já tem conta com esse e-mail, use Entrar ou Esqueci minha senha.</>
        : <>Se existir uma conta com <b>{enviado}</b>, enviamos um link para criar uma nova senha.</>}</div>
      <p className="muted" style={{ fontSize: ".85rem" }}>Não chegou? Veja a caixa de spam ou promoções.</p>
      <button className="btn" onClick={() => trocarAba("entrar")}>Voltar para Entrar</button></>;
  } else if (aba === "criar" || completar) {
    if (!metodo && !completar) body = <><h2>Criar sua conta</h2><p className="muted">Escolha como quer entrar.</p>{metodos("Continuar")}</>;
    else body = <>
      <h2>Complete seu cadastro</h2>
      {completar && app.email && <p className="muted" style={{ fontSize: ".88rem" }}>Conta: <b>{app.email}</b></p>}
      <div className="field"><span>Você é</span><div className="seg">
        <label className={f.tipo !== "prof" ? "on" : ""}><input type="radio" name="au-tipo" checked={f.tipo !== "prof"} onChange={() => setF({ ...f, tipo: "cliente" })} />Cliente</label>
        <label className={f.tipo === "prof" ? "on" : ""}><input type="radio" name="au-tipo" checked={f.tipo === "prof"} onChange={() => setF({ ...f, tipo: "prof" })} />Profissional ou empresa</label></div></div>
      <div className="split"><label className="field"><span>Nome completo</span><input value={f.nome} onChange={set("nome")} autoComplete="name" /></label>
        <label className="field"><span>Profissão</span><input value={f.prof} onChange={set("prof")} placeholder="Ex.: Professora" /></label></div>
      {!completar && <div className="split"><label className="field"><span>E-mail</span><input type="email" value={f.email} onChange={set("email")} autoComplete="email" /></label>
        <label className="field"><span>Senha (mínimo 6)</span><input type="password" value={f.senha} onChange={set("senha")} autoComplete="new-password" /></label></div>}
      <div className="split"><label className="field"><span>Telefone celular</span><input inputMode="tel" value={f.tel} onChange={set("tel")} placeholder="(85) 9 0000-0000" /></label>
        <label className="field"><span>CPF ou CNPJ</span><input inputMode="numeric" value={f.cpf} onChange={set("cpf")} placeholder="CPF ou CNPJ da empresa" /></label></div>
      <div className="split"><label className="field"><span>{digits(f.cpf).length === 14 ? "Data de abertura (opcional)" : "Data de nascimento"}</span><input type="date" max={today()} value={f.nasc} onChange={set("nasc")} /></label>
        <div className="split"><label className="field"><span>Estado</span><select value={f.uf} onChange={(e) => setF({ ...f, uf: e.target.value, cidade: "" })}>{Object.keys(UFN).map((u) => <option key={u} value={u}>{u} · {UFN[u]}</option>)}</select></label>
          <label className="field"><span>Cidade</span><select value={f.cidade} onChange={set("cidade")}><option value="">Escolha a cidade</option>{(cidades?.[f.uf] || []).map((c) => <option key={c}>{c}</option>)}</select></label></div></div>
      {f.tipo === "prof" && <>
        <div className="split"><label className="field"><span>Nome do negócio</span><input value={f.neg} onChange={set("neg")} /></label>
          <label className="field"><span>Tipo de serviço</span><select value={f.cat} onChange={set("cat")}>{CATS.map((c) => <option key={c}>{c}</option>)}</select></label></div>
        <label className="field"><span>Endereço de atendimento</span><input value={f.end} onChange={set("end")} /></label>
        <div className="card stack" style={{ background: "var(--surface-2)", border: 0, padding: 12 }}><b>Localizar no Google</b>
          <p className="muted" style={{ fontSize: ".85rem" }}>Procure seu negócio no Google Maps. Se ele aparecer, toque em Compartilhar, copie o link e cole abaixo. Assim o botão Como chegar leva ao ponto exato.</p>
          <div className="row"><a className="btn" href={buscaGoogle(f.neg, f.end, f.cidade, f.uf)} target="_blank" rel="noopener"><Ico svg={GLOGO} />Localizar no Google</a></div>
          <label className="field"><span>Link do Google Maps (opcional)</span><input type="url" value={f.maps} onChange={set("maps")} placeholder="https://maps.app.goo.gl/..." /></label></div>
      </>}
      {errBox}
      <button className="btn primary" onClick={criarConta} disabled={env}>{env ? "Criando…" : completar ? "Concluir cadastro" : "Criar conta"}</button>
      <p className="muted" style={{ fontSize: ".8rem" }}>Seus dados ficam protegidos. O CPF ou CNPJ não aparece para ninguém.</p>
      {completar && <button className="linkbtn" onClick={app.sair}>Usar outra conta</button>}
    </>;
  } else {
    body = <>
      <h2>Entrar</h2>
      <label className="field"><span>E-mail</span><input type="email" value={f.email} onChange={set("email")} autoComplete="email" /></label>
      <label className="field"><span>Senha</span><input type="password" value={f.senha} onChange={set("senha")} autoComplete="current-password" onKeyDown={(e) => { if (e.key === "Enter") entrar(); }} /></label>
      {errBox}
      <button className="btn primary" onClick={entrar} disabled={env}>{env ? "Entrando…" : "Entrar"}</button>
      <button className="linkbtn" onClick={esqueci} disabled={env}>Esqueci minha senha</button>
      {(LOGIN_GOOGLE || LOGIN_APPLE) && <>
        <div className="ou"><span>ou</span></div>
        {LOGIN_GOOGLE && <button className="btn auth google" onClick={() => social("google")}><Ico svg={GLOGO} />Entrar com Google</button>}
        {LOGIN_APPLE && <button className="btn auth apple" onClick={() => social("apple")}><Ico svg={ALOGO} />Entrar com Apple</button>}
      </>}
    </>;
  }
  return (
    <div className="authwrap">
      {!completar && <div className="tabs"><button className={aba === "criar" ? "on" : ""} onClick={() => trocarAba("criar")}>Criar conta</button><button className={aba === "entrar" ? "on" : ""} onClick={() => trocarAba("entrar")}>Entrar</button></div>}
      {paraAgendar && !enviado && <div className="okbox" style={{ marginBottom: 12 }}><b>Falta pouco para concluir seu agendamento.</b> {completar ? "Complete seu cadastro" : "Crie sua conta grátis (com o Google é um toque só)"} e você volta direto para confirmar o horário escolhido.</div>}
      <div className="card stack">{body}</div>
    </div>
  );
}
