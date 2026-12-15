"use client";
import { useRecorte } from "@/components/Recorte";
import { useState } from "react";
import { useApp } from "@/components/App";
import { Protegido } from "@/components/Protegido";
import { Avatar, GoogleAgendaCard, TemaCard } from "@/components/ui";
import { apagarFoto, rpc, subirFoto } from "@/lib/dados";
import { fmtBR, idade, today } from "@/lib/datas";
import { digits, docTipo, emailValido, fmtCPF, mascaraTel, msgErro } from "@/lib/formato";
import { UFN } from "@/lib/constantes";
import { useCidades } from "@/lib/cidades";
import { supa } from "@/lib/supabase/client";

export default function Page() { return <Protegido><Perfil /></Protegido>; }

function Perfil() {
  const app = useApp(); const c = app.perfil!;
  return (
    <>
      <div className="row" style={{ marginBottom: 16, flexWrap: "nowrap" }}>
        <Avatar id={c.id} nome={c.nome} foto={c.foto} size={64} round />
        <div><div className="label">{app.fornecedor ? "Meu perfil de cliente" : "Meu perfil"}</div><h1 style={{ marginTop: 2 }}>{c.nome}</h1>{c.profissao && <div className="muted">{c.profissao}</div>}</div>
      </div>
      <div className="split" style={{ alignItems: "start" }}>
        <CartaoDados />
        <div className="stack"><GoogleAgendaCard /><TemaCard tema={app.tema} setTema={app.setTema} /><Senha />
          <div className="card stack"><h3>Sair</h3><button className="btn" onClick={app.sair}>Sair da conta</button></div></div>
      </div>
    </>
  );
}

function CartaoDados() {
  const app = useApp(); const c = app.perfil!; const pv = app.privado; const [recorte, recortar] = useRecorte();
  const cidades = useCidades();
  const [ed, setEd] = useState(false);
  const [f, setF] = useState({ nome: "", prof: "", nasc: "", tel: "", email: "", uf: "", cidade: "" });
  const [env, setEnv] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  function abrir() { setF({ nome: c.nome, prof: c.profissao, nasc: pv?.nascimento || "", tel: c.telefone, email: c.email, uf: c.uf, cidade: c.cidade }); setEd(true); }
  async function salvar() {
    const nome = f.nome.trim(); if (!nome) { app.toast("Informe seu nome."); return; }
    if (digits(f.tel).length < 10) { app.toast("Digite o telefone com DDD."); return; }
    const em = f.email.trim().toLowerCase(); if (!emailValido(em)) { app.toast("Digite um e-mail válido."); return; }
    if (!f.cidade) { app.toast("Escolha a sua cidade."); return; }
    setEnv(true);
    try {
      const cf = await rpc<string[]>("verificar_cadastro", { p_email: em !== c.email ? em : "", p_tel: f.tel, p_cpf: "" });
      if (cf.length) { app.toast(cf.join(" ")); return; }
      const { error } = await supa().from("perfis").update({ nome, profissao: f.prof.trim(), telefone: f.tel.trim(), uf: f.uf, cidade: f.cidade }).eq("id", c.id);
      if (error) throw error;
      await rpc("salvar_privado", { p_nascimento: f.nasc || null });
      let extra = "";
      if (em !== c.email) {
        const { error: e2 } = await supa().auth.updateUser({ email: em });
        if (e2) throw e2;
        extra = " Enviamos um link para o novo e-mail. A troca vale depois que você confirmar.";
      }
      setEd(false); await app.recarregar(); app.toast("Perfil salvo." + extra);
    } catch (e) { app.toast(msgErro(e)); } finally { setEnv(false); }
  }
  async function trocarFoto(fl: FileList | null) {
    const bruto = fl?.[0]; if (!bruto) return;
    const file = await recortar(bruto, { aspecto: 1, redondo: true, largura: 400, titulo: "Ajustar foto de perfil" }); if (!file) return;
    try {
      const url = await subirFoto(file, 400, c.id);
      const antiga = c.foto;
      const { error } = await supa().from("perfis").update({ foto: url }).eq("id", c.id); if (error) throw error;
      if (antiga) apagarFoto(antiga);
      await app.recarregar(); app.toast("Foto atualizada.");
    } catch (e) { app.toast(e instanceof Error && e.message === "imagem" ? "Não consegui abrir essa imagem. Tente um arquivo JPG ou PNG." : msgErro(e)); }
  }
  async function tirarFoto() {
    const antiga = c.foto;
    await supa().from("perfis").update({ foto: "" }).eq("id", c.id);
    if (antiga) apagarFoto(antiga);
    await app.recarregar();
  }

  if (ed) return (
    <div className="card stack">{recorte}<h3>Editar meu perfil</h3>
      <div className="row"><Avatar id={c.id} nome={c.nome} foto={c.foto} size={72} round />
        <div className="stack" style={{ gap: 6 }}>
          <label className="btn sm">{c.foto ? "Trocar foto" : "Adicionar foto"}<input type="file" accept="image/*" hidden onChange={(e) => { trocarFoto(e.target.files); e.target.value = ""; }} /></label>
          {c.foto && <button className="btn sm danger" onClick={tirarFoto}>Remover foto</button>}
        </div></div>
      <p className="muted" style={{ fontSize: ".82rem", margin: 0 }}>Escolha uma foto para seu perfil de Cliente.</p>
      <label className="field"><span>Nome</span><input value={f.nome} onChange={set("nome")} /></label>
      <label className="field"><span>Profissão</span><input value={f.prof} onChange={set("prof")} placeholder="Ex.: Professora" /></label>
      <label className="field"><span>Data de nascimento</span><input type="date" max={today()} value={f.nasc} onChange={set("nasc")} /></label>
      <label className="field"><span>Telefone</span><input inputMode="tel" placeholder="(85) 9 0000-0000" value={f.tel} onChange={(e) => setF({ ...f, tel: mascaraTel(e.target.value) })} /></label>
      <label className="field"><span>E-mail</span><input type="email" value={f.email} onChange={set("email")} readOnly={c.login !== "email"} /></label>
      <label className="field"><span>{docTipo(pv?.cpf)}</span><input value={fmtCPF(pv?.cpf)} readOnly /></label>
      <p className="muted" style={{ fontSize: ".8rem" }}>O {docTipo(pv?.cpf)} fica ligado à conta e não pode ser alterado.</p>
      <div className="split">
        <label className="field"><span>Estado</span><select value={f.uf} onChange={(e) => setF({ ...f, uf: e.target.value, cidade: "" })}>{Object.keys(UFN).map((u) => <option key={u} value={u}>{u} · {UFN[u]}</option>)}</select></label>
        <label className="field"><span>Cidade</span><select value={f.cidade} onChange={set("cidade")}><option value="">Escolha a cidade</option>{(cidades?.[f.uf] || []).map((x) => <option key={x}>{x}</option>)}</select></label>
      </div>
      <div className="row"><button className="btn primary" onClick={salvar} disabled={env}>{env ? "Salvando…" : "Salvar"}</button><button className="btn" onClick={() => setEd(false)}>Cancelar</button></div>
      <ExcluirConta />
    </div>
  );
  const a = idade(pv?.nascimento);
  return (
    <div className="card stack"><div className="secthead"><h3>Meus dados</h3><button className="btn sm" onClick={abrir}>Editar</button></div>
      <dl className="view">
        <dt>Nome</dt><dd>{c.nome}</dd>
        <dt>Profissão</dt><dd>{c.profissao || <span className="muted">Não informada</span>}</dd>
        <dt>Nascimento</dt><dd>{pv?.nascimento ? <>{fmtBR(pv.nascimento)} <span className="muted">({a} anos)</span></> : <span className="muted">Não informado</span>}</dd>
        <dt>Telefone</dt><dd>{c.telefone}</dd><dt>E-mail</dt><dd>{c.email}</dd><dt>{docTipo(pv?.cpf)}</dt><dd>{fmtCPF(pv?.cpf)}</dd><dt>Cidade</dt><dd>{c.cidade}/{c.uf}</dd>
      </dl>
    </div>
  );
}

function Senha() {
  const app = useApp();
  const [s, setS] = useState(""); const [env, setEnv] = useState(false);
  if (app.perfil?.login !== "email") return null;
  async function salvar() {
    if (s.length < 6) { app.toast("A senha precisa ter pelo menos 6 caracteres."); return; }
    setEnv(true);
    const { error } = await supa().auth.updateUser({ password: s });
    setEnv(false);
    if (error) app.toast(msgErro(error)); else { setS(""); app.toast("Senha trocada."); }
  }
  return (
    <div className="card stack"><h3>Trocar senha</h3>
      <div className="row" style={{ flexWrap: "nowrap" }}><input type="password" autoComplete="new-password" placeholder="Nova senha (mínimo 6)" value={s} onChange={(e) => setS(e.target.value)} />
        <button className="btn" onClick={salvar} disabled={env}>Salvar</button></div>
    </div>
  );
}

/** apagar a conta de vez (fica no fim de "Editar meu perfil") */
function ExcluirConta() {
  const app = useApp();
  const [aberto, setAberto] = useState(false); const [txt, setTxt] = useState(""); const [env, setEnv] = useState(false);
  async function excluir() {
    setEnv(true);
    try {
      await rpc("excluir_conta", {});
      try { await supa().auth.signOut(); } catch { /* a conta já não existe */ }
      window.location.href = "/?conta=excluida";
    } catch (e) { app.toast(msgErro(e)); setEnv(false); }
  }
  if (!aberto) return <div className="row" style={{ borderTop: "1px solid var(--line)", paddingTop: 12 }}><button className="btn sm danger" onClick={() => setAberto(true)}>Excluir minha conta</button></div>;
  return (
    <div className="stack" style={{ borderTop: "1px solid var(--line)", paddingTop: 12, gap: 8 }}>
      <b style={{ color: "var(--bad)" }}>Excluir conta</b>
      <p style={{ fontSize: ".88rem" }}>Isso apaga sua conta e seus dados de vez, e não dá para desfazer. Seus próximos agendamentos serão cancelados.{app.fornecedor ? " Sua página de profissional, seus serviços, fotos e a agenda do negócio também serão apagados." : ""}</p>
      <label className="field"><span>Para confirmar, digite EXCLUIR</span><input value={txt} onChange={(e) => setTxt(e.target.value)} autoComplete="off" /></label>
      <div className="row"><button className="btn danger solid" disabled={env || txt.trim().toUpperCase() !== "EXCLUIR"} onClick={excluir}>{env ? "Excluindo…" : "Excluir minha conta"}</button><button className="btn" onClick={() => { setAberto(false); setTxt(""); }}>Cancelar</button></div>
    </div>
  );
}
