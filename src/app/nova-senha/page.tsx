"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/App";
import { supa } from "@/lib/supabase/client";
import { msgErro } from "@/lib/formato";

export default function NovaSenha() {
  const app = useApp(); const router = useRouter();
  const [s, setS] = useState(""); const [env, setEnv] = useState(false);
  async function salvar() {
    if (s.length < 6) { app.toast("A senha precisa ter pelo menos 6 caracteres."); return; }
    setEnv(true);
    const { error } = await supa().auth.updateUser({ password: s });
    setEnv(false);
    if (error) { app.toast(msgErro(error)); return; }
    app.toast("Senha trocada."); router.push(app.fornecedor ? "/painel" : "/agenda");
  }
  return (
    <div className="authwrap"><div className="card stack"><h2>Criar nova senha</h2>
      {!app.uid && !app.carregando ? <p className="muted">O link expirou. Volte em Entrar e peça um novo link.</p> : <>
        <label className="field"><span>Nova senha (mínimo 6)</span><input type="password" autoComplete="new-password" value={s} onChange={(e) => setS(e.target.value)} /></label>
        <button className="btn primary" onClick={salvar} disabled={env}>Salvar senha</button></>}
    </div></div>
  );
}
