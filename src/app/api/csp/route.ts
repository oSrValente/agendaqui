import { NextResponse, type NextRequest } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Recebe os avisos da Content-Security-Policy (modo Report-Only) e grava no log da Vercel.
 * Serve para ver se algo do site seria bloqueado antes de ligar a CSP de verdade.
 */
export async function POST(req: NextRequest) {
  const texto = (await req.text().catch(() => "")).slice(0, 4000);
  try {
    const j = JSON.parse(texto);
    const r = j?.["csp-report"] || j?.[0]?.body || j;
    console.warn("csp-aviso", JSON.stringify({
      pagina: r?.["document-uri"] || r?.documentURL, bloqueado: r?.["blocked-uri"] || r?.blockedURL,
      regra: r?.["violated-directive"] || r?.effectiveDirective,
    }));
  } catch { /* corpo inválido: ignora */ }
  return new NextResponse(null, { status: 204 });
}
