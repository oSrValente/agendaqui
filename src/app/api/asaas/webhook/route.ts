import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "crypto";
import { conferirCobranca } from "@/lib/asaas";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const EVENTOS = new Set(["PAYMENT_RECEIVED", "PAYMENT_CONFIRMED"]);

function igual(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Aviso automático do Asaas. Não confiamos no conteúdo: só usamos o id da cobrança
 * e conferimos no próprio Asaas se ela foi paga. Sempre responde 200 para a fila do Asaas não parar.
 */
export async function POST(req: NextRequest) {
  const token = (process.env.ASAAS_WEBHOOK_TOKEN || "").trim();
  if (token && !igual(req.headers.get("asaas-access-token") || "", token)) return NextResponse.json({ ok: false }, { status: 401 });
  const j = await req.json().catch(() => null);
  const id = j?.payment?.id;
  if (j && EVENTOS.has(j.event) && typeof id === "string") {
    try { await conferirCobranca(id); }
    catch (e) { console.error("asaas/webhook", id, e); return NextResponse.json({ ok: false }, { status: 500 }); }
  }
  return NextResponse.json({ ok: true });
}
