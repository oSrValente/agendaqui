import { NextRequest, NextResponse } from "next/server";
import { devolverPendentes, devolverReserva } from "@/lib/devolver";

export const dynamic = "force-dynamic";

/**
 * Chamada pelo site logo depois de um cancelamento. Não precisa de login:
 * só devolve o que o banco marcou para devolver, sempre para quem pagou.
 */
export async function POST(req: NextRequest) {
  const { reserva } = await req.json().catch(() => ({}));
  if (typeof reserva !== "string" || !/^[0-9a-f-]{36}$/i.test(reserva)) return NextResponse.json({ erro: "Reserva inválida." }, { status: 400 });
  try { return NextResponse.json({ status: await devolverReserva(reserva) }); }
  catch (e) { console.error("mp/devolver", e); return NextResponse.json({ status: "falhou" }); }
}

/** rodada diária da Vercel (vercel.json) para devoluções que falharam na hora */
export async function GET() {
  try { return NextResponse.json({ feitas: await devolverPendentes() }); }
  catch (e) { console.error("mp/devolver pendentes", e); return NextResponse.json({ feitas: 0 }); }
}
