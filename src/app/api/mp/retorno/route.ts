import { NextResponse, type NextRequest } from "next/server";
import { conferirPagamentoMP } from "@/lib/mp";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** volta do cartão: confere o pagamento na hora e leva o cliente para a agenda */
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const f = url.searchParams.get("f") || "";
  const id = url.searchParams.get("payment_id") || url.searchParams.get("collection_id") || "";
  let st = "pendente";
  if (/^[0-9a-f-]{36}$/i.test(f) && /^\d{1,20}$/.test(id)) {
    try { st = (await conferirPagamentoMP(f, id)).status; } catch (e) { console.error("mp/retorno", e); }
  } else if (url.searchParams.get("status") === "null" || url.searchParams.get("collection_status") === "null") st = "cancelado";
  return NextResponse.redirect(new URL("/agenda?pagamento=" + encodeURIComponent(st), url.origin));
}
