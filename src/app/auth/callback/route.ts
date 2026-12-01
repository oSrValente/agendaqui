import { NextResponse, type NextRequest } from "next/server";
import { supaServidor } from "@/lib/supabase/server";

/** volta do link de confirmação de e-mail, da troca de senha e (etapa 2) do login com Google/Apple */
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next") || "/entrar?pronto=1";
  const destino = next.startsWith("/") ? next : "/";
  if (code) {
    const s = await supaServidor();
    const { error } = await s.auth.exchangeCodeForSession(code);
    if (error) return NextResponse.redirect(new URL("/entrar?erro=link", url.origin));
  }
  return NextResponse.redirect(new URL(destino, url.origin));
}
