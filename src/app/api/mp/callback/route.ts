import { NextResponse, type NextRequest } from "next/server";
import { supaServidor } from "@/lib/supabase/server";
import { lerEstado } from "@/lib/google";
import { supaAdmin } from "@/lib/supabase/admin";
import { MP_REDIRECT, mpConfig, pedirToken, salvarConta } from "@/lib/mp";
import { caminhoSeguro } from "@/lib/volta";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** volta do Mercado Pago: guarda as chaves (cifradas) e liga o recebimento online do profissional */
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const cfg = mpConfig();
  const est = cfg ? lerEstado(url.searchParams.get("state") || "", cfg.segredo) : null;
  const volta = caminhoSeguro(est?.volta, "/painel");
  const ir = (q: string) => NextResponse.redirect(new URL(volta + (volta.includes("?") ? "&" : "?") + "mp=" + q, url.origin));
  if (!cfg || !est) return ir("erro");
  const code = url.searchParams.get("code");
  if (!code) return ir("cancelado");
  const s = await supaServidor();
  const { data: { user } } = await s.auth.getUser();
  if (!user || user.id !== est.uid) return ir("erro");
  const { data: f } = await supaAdmin().from("fornecedores").select("id").eq("dono_id", user.id).maybeSingle();
  if (!f) return ir("erro");
  try {
    const t = await pedirToken({ grant_type: "authorization_code", code, redirect_uri: MP_REDIRECT });
    await salvarConta(f.id, t);
    return ir("ok");
  } catch (e) { console.error("mp/callback", e); return ir("erro"); }
}
