import { NextResponse, type NextRequest } from "next/server";
import { supaServidor } from "@/lib/supabase/server";
import { caminhoSeguro } from "@/lib/volta";

/** volta do link de confirmação de e-mail, da troca de senha e (etapa 2) do login com Google/Apple */
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  // só caminhos do próprio site (evita mandar a pessoa para um site falso depois do login)
  const destino = caminhoSeguro(url.searchParams.get("next") || "/entrar?pronto=1", "/");
  if (code) {
    const s = await supaServidor();
    const { error } = await s.auth.exchangeCodeForSession(code);
    if (error) return NextResponse.redirect(new URL("/entrar?erro=link", url.origin));
  }
  return NextResponse.redirect(new URL(destino, url.origin));
}
