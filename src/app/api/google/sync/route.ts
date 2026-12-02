import { NextResponse, type NextRequest } from "next/server";
import { supaServidor } from "@/lib/supabase/server";
import { sincronizarReserva } from "@/lib/google";

export const dynamic = "force-dynamic";

/** chamado pelo app depois de marcar, remarcar, confirmar ou cancelar */
export async function POST(req: NextRequest) {
  const { reserva } = await req.json().catch(() => ({}));
  if (typeof reserva !== "string" || !/^[0-9a-f-]{36}$/i.test(reserva)) return NextResponse.json({ ok: false }, { status: 400 });
  const s = await supaServidor();
  const { data: { user } } = await s.auth.getUser();
  if (!user) return NextResponse.json({ ok: false }, { status: 401 });
  await sincronizarReserva(s, reserva);
  return NextResponse.json({ ok: true });
}
