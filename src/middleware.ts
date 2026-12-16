import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/** único site de fora que pode chamar a /api pelo navegador (CORS). Nunca "*". */
const ORIGEM_OFICIAL = "https://agendaqui.me";
const ORIGENS_OK = new Set([ORIGEM_OFICIAL, "https://www.agendaqui.me"]);
/** páginas que só fazem sentido com login: sem sessão, o servidor já manda para /entrar */
const SO_LOGADO = /^\/(painel|agenda|perfil)(\/|$)/;

/**
 * 1) CORS e CSRF na /api: pedido que muda dados (POST, PUT, DELETE…) vindo de OUTRO site é recusado (403).
 *    Avisos automáticos (Mercado Pago, rodada diária da Vercel) não mandam "Origin" e passam.
 * 2) Mantém a sessão de login renovada nos cookies.
 * 3) /painel, /agenda e /perfil sem login vão para /entrar (os dados já são protegidos no banco pela RLS).
 */
export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const api = pathname.startsWith("/api/");
  const origem = req.headers.get("origin");
  const origemOk = !origem || origem === req.nextUrl.origin || ORIGENS_OK.has(origem);

  if (api) {
    if (req.method === "OPTIONS") {
      const r = new NextResponse(null, { status: origemOk ? 204 : 403 });
      if (origem && ORIGENS_OK.has(origem)) {
        r.headers.set("Access-Control-Allow-Origin", ORIGEM_OFICIAL);
        r.headers.set("Access-Control-Allow-Methods", "GET, POST");
        r.headers.set("Access-Control-Allow-Headers", "Content-Type");
        r.headers.set("Access-Control-Max-Age", "600");
      }
      r.headers.set("Vary", "Origin");
      return r;
    }
    if (!origemOk && req.method !== "GET" && req.method !== "HEAD") {
      return NextResponse.json({ erro: "Origem não permitida." }, { status: 403, headers: { Vary: "Origin" } });
    }
  }

  let res = NextResponse.next({ request: req });
  const s = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (lista) => {
        lista.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        lista.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });
  const { data: { user } } = await s.auth.getUser();

  if (!user && SO_LOGADO.test(pathname)) {
    const destino = new URL("/entrar", req.url);
    destino.searchParams.set("volta", pathname + req.nextUrl.search);
    const r = NextResponse.redirect(destino);
    res.cookies.getAll().forEach((c) => r.cookies.set(c));
    return r;
  }
  if (api && origem === ORIGEM_OFICIAL) { res.headers.set("Access-Control-Allow-Origin", ORIGEM_OFICIAL); res.headers.set("Vary", "Origin"); }
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|cidades.json|sw.js|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|webp)$).*)"],
};
