"use client";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useApp } from "./App";
import { GCAL, GLOGO } from "./icones";
import { supa } from "@/lib/supabase/client";

const AVISOS: Record<string, string> = {
  ok: "Google Agenda conectada. Seus agendamentos confirmados vão aparecer nela sozinhos.",
  cancelado: "Conexão com a Google Agenda cancelada.",
  permissao: "Para conectar, deixe marcada a permissão de ver e editar eventos da agenda.",
  config: "A ligação com a Google Agenda ainda está sendo configurada. Tente mais tarde.",
  erro: "Não deu para conectar a Google Agenda. Tente de novo.",
};

/** Liga a conta à Google Agenda: cada agendamento confirmado entra na agenda sozinho */
export function GoogleAgendaCard() {
  const app = useApp(); const path = usePathname(); const router = useRouter();
  const [email, setEmail] = useState<string | null | undefined>(undefined);
  const [env, setEnv] = useState(false);

  useEffect(() => {
    if (!app.uid) return;
    (async () => { const { data, error } = await supa().rpc("google_status"); setEmail(error ? null : ((data as string | null) || null)); })();
  }, [app.uid]);

  // volta do Google com ?google=...
  useEffect(() => {
    const u = new URL(window.location.href); const g = u.searchParams.get("google");
    if (!g) return;
    app.toast(AVISOS[g] || AVISOS.erro);
    u.searchParams.delete("google");
    router.replace(u.pathname + (u.search || ""), { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const volta = typeof window !== "undefined" ? window.location.pathname + window.location.search : path;
  async function desconectar() {
    setEnv(true);
    try { const r = await fetch("/api/google/desconectar", { method: "POST" }); if (!r.ok) throw new Error(); setEmail(null); app.toast("Google Agenda desconectada. Os eventos que já estavam lá continuam na agenda."); }
    catch { app.toast("Não deu para desconectar. Tente de novo."); } finally { setEnv(false); }
  }

  return (
    <div className="card stack"><div className="secthead"><h3 className="row" style={{ gap: 8, flexWrap: "nowrap" }}><span className="logo-marca" style={{ display: "inline-flex" }} dangerouslySetInnerHTML={{ __html: GCAL }} />Google Agenda</h3>{email && <span className="chip ok">Conectada</span>}</div>
      {email
        ? <>
          <p className="muted" style={{ fontSize: ".9rem" }}>Ligada a <b style={{ color: "var(--ink)" }}>{email}</b>. Cada agendamento confirmado entra sozinho na sua agenda, e remarcações e cancelamentos são atualizados lá também.</p>
          <button className="btn" onClick={desconectar} disabled={env}>{env ? "Desconectando…" : "Desconectar"}</button>
        </>
        : <>
          <p className="muted" style={{ fontSize: ".9rem" }}>Conecte sua Google Agenda e cada agendamento confirmado entra nela sozinho, com remarcações e cancelamentos atualizados.</p>
          <a className="btn" href={"/api/google/conectar?volta=" + encodeURIComponent(volta)} aria-disabled={email === undefined}><span style={{ display: "inline-flex" }} dangerouslySetInnerHTML={{ __html: GLOGO }} />Conectar Google Agenda</a>
        </>}
    </div>
  );
}
