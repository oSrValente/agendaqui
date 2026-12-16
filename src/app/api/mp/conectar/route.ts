import { NextResponse, type NextRequest } from "next/server";
import { supaServidor } from "@/lib/supabase/server";
import { assinarEstado } from "@/lib/google";
import { MP_REDIRECT, mpConfig } from "@/lib/mp";
import { caminhoSeguro } from "@/lib/volta";

export const dynamic = "force-dynamic";

/** leva o profissional ao Mercado Pago para autorizar o AgendAqui a cobrar em nome dele */
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const volta = caminhoSeguro(url.searchParams.get("volta"), "/painel").slice(0, 200);
  const cfg = mpConfig();
  if (!cfg) return NextResponse.redirect(new URL(volta + (volta.includes("?") ? "&" : "?") + "mp=erro", url.origin));
  const s = await supaServidor();
  const { data: { user } } = await s.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/entrar", url.origin));
  const est = assinarEstado({ uid: user.id, volta }, cfg.segredo);
  const q = new URLSearchParams({ client_id: cfg.id, response_type: "code", platform_id: "mp", state: est, redirect_uri: MP_REDIRECT });
  return NextResponse.redirect("https://auth.mercadopago.com/authorization?" + q.toString());
}
