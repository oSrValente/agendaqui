import { NextResponse, type NextRequest } from "next/server";
import { supaServidor } from "@/lib/supabase/server";
import { cifrar, ESCOPO_AGENDA, googleConfig, lerEstado, sincronizarReserva } from "@/lib/google";
import { today } from "@/lib/datas";
import { caminhoSeguro } from "@/lib/volta";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** volta do Google: guarda a chave (cifrada) e manda os próximos agendamentos para a agenda */
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const cfg = googleConfig();
  const est = cfg ? lerEstado(url.searchParams.get("state") || "", cfg.segredo) : null;
  const volta = caminhoSeguro(est?.volta, "/perfil");
  const ir = (q: string) => NextResponse.redirect(new URL(volta + (volta.includes("?") ? "&" : "?") + "google=" + q, url.origin));
  if (!cfg || !est) return ir("erro");
  if (url.searchParams.get("error")) return ir("cancelado");
  const s = await supaServidor();
  const { data: { user } } = await s.auth.getUser();
  if (!user || user.id !== est.uid) return ir("erro");

  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code: url.searchParams.get("code") || "", client_id: cfg.id, client_secret: cfg.segredo,
      redirect_uri: url.origin + "/api/google/callback", grant_type: "authorization_code" }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.refresh_token) return ir("erro");
  if (!String(j.scope || "").split(" ").includes(ESCOPO_AGENDA)) return ir("permissao");
  let email = "";
  try { email = JSON.parse(Buffer.from(String(j.id_token).split(".")[1], "base64url").toString("utf8")).email || ""; } catch { /* sem e-mail */ }
  const { error } = await s.rpc("google_salvar", { p_email: email, p_token: cifrar(j.refresh_token, cfg.segredo) });
  if (error) return ir("erro");

  // agendamentos confirmados daqui para frente (como cliente e como profissional)
  const { data: forn } = await s.from("fornecedores").select("id").eq("dono_id", user.id);
  const filtro = [`cliente_id.eq.${user.id}`, ...(forn || []).map((f) => `fornecedor_id.eq.${f.id}`)].join(",");
  const { data: rs } = await s.from("reservas").select("id").eq("status", "ativa").gte("data", today()).or(filtro).order("data").limit(40);
  for (const x of rs || []) await sincronizarReserva(s, x.id);
  return ir("ok");
}
