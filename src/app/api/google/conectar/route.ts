import { NextResponse, type NextRequest } from "next/server";
import { supaServidor } from "@/lib/supabase/server";
import { assinarEstado, ESCOPO_AGENDA, googleConfig } from "@/lib/google";

export const dynamic = "force-dynamic";

/** leva a pessoa ao Google para autorizar a Google Agenda */
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const volta = (url.searchParams.get("volta") || "/perfil").startsWith("/") ? url.searchParams.get("volta") || "/perfil" : "/perfil";
  const cfg = googleConfig();
  const ir = (q: string) => NextResponse.redirect(new URL(volta + (volta.includes("?") ? "&" : "?") + q, url.origin));
  if (!cfg) return ir("google=config");
  const s = await supaServidor();
  const { data: { user } } = await s.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/entrar", url.origin));
  const q = new URLSearchParams({
    client_id: cfg.id, redirect_uri: url.origin + "/api/google/callback", response_type: "code",
    scope: "openid email " + ESCOPO_AGENDA, access_type: "offline", prompt: "consent", include_granted_scopes: "true",
    state: assinarEstado({ uid: user.id, volta }, cfg.segredo), ...(user.email ? { login_hint: user.email } : {}),
  });
  return NextResponse.redirect("https://accounts.google.com/o/oauth2/v2/auth?" + q.toString());
}
