import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { supaServidor } from "@/lib/supabase/server";
import { devolverPendentes, devolverReserva } from "@/lib/devolver";

export const dynamic = "force-dynamic";

/**
 * Chamada pelo site logo depois de um cancelamento. Exige login e que a pessoa seja
 * o cliente ou o profissional da reserva (o banco só mostra a reserva para eles).
 * Só devolve o que o banco marcou para devolver, sempre para quem pagou.
 */
export async function POST(req: NextRequest) {
  const { reserva } = await req.json().catch(() => ({}));
  if (typeof reserva !== "string" || !/^[0-9a-f-]{36}$/i.test(reserva)) return NextResponse.json({ erro: "Reserva inválida." }, { status: 400 });
  const s = await supaServidor();
  const { data: { user } } = await s.auth.getUser();
  if (!user) return NextResponse.json({ erro: "Entre na sua conta." }, { status: 401 });
  const { data: r } = await s.from("reservas").select("id").eq("id", reserva).maybeSingle();
  if (!r) return NextResponse.json({ erro: "Reserva não encontrada." }, { status: 404 });
  try { return NextResponse.json({ status: await devolverReserva(reserva) }); }
  catch (e) { console.error("mp/devolver", e); return NextResponse.json({ status: "falhou" }); }
}

function igual(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** rodada diária da Vercel (vercel.json) para devoluções que falharam na hora. A Vercel manda a CRON_SECRET. */
export async function GET(req: NextRequest) {
  const segredo = (process.env.CRON_SECRET || "").trim();
  if (!segredo || !igual(req.headers.get("authorization") || "", `Bearer ${segredo}`)) return NextResponse.json({ erro: "Não autorizado." }, { status: 401 });
  try { return NextResponse.json({ feitas: await devolverPendentes() }); }
  catch (e) { console.error("mp/devolver pendentes", e); return NextResponse.json({ feitas: 0 }); }
}
