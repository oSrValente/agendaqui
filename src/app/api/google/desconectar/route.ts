import { NextResponse } from "next/server";
import { supaServidor } from "@/lib/supabase/server";
import { decifrar, googleConfig } from "@/lib/google";

export const dynamic = "force-dynamic";

export async function POST() {
  const s = await supaServidor();
  const { data: { user } } = await s.auth.getUser();
  if (!user) return NextResponse.json({ ok: false }, { status: 401 });
  const { data: token, error } = await s.rpc("google_desconectar");
  if (error) return NextResponse.json({ ok: false }, { status: 500 });
  const cfg = googleConfig();
  if (cfg && token) {
    try { await fetch("https://oauth2.googleapis.com/revoke?token=" + encodeURIComponent(decifrar(token as string, cfg.segredo)), { method: "POST" }); } catch { /* já desligado no app */ }
  }
  return NextResponse.json({ ok: true });
}
