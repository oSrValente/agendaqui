import { NextResponse, type NextRequest } from "next/server";
import { conferirPagamentoMP } from "@/lib/mp";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * Aviso automático do Mercado Pago. Não confiamos no conteúdo: usamos só o número do pagamento
 * e conferimos no próprio Mercado Pago, com a chave do profissional (?f=), se ele foi aprovado.
 */
export async function POST(req: NextRequest) {
  const url = new URL(req.url);
  const f = url.searchParams.get("f") || "";
  const j = await req.json().catch(() => ({}));
  const tipo = j?.type || j?.topic || url.searchParams.get("type") || url.searchParams.get("topic");
  const id = String(j?.data?.id || url.searchParams.get("data.id") || url.searchParams.get("id") || "");
  if (tipo === "payment" && /^[0-9a-f-]{36}$/i.test(f) && /^\d{1,20}$/.test(id)) {
    try { await conferirPagamentoMP(f, id); }
    catch (e) { console.error("mp/webhook", id, e); return NextResponse.json({ ok: false }, { status: 500 }); }
  }
  return NextResponse.json({ ok: true });
}
