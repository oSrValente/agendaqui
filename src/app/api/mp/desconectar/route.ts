import { NextResponse } from "next/server";
import { supaServidor } from "@/lib/supabase/server";
import { supaAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/** o profissional desliga a conta Mercado Pago: volta a receber no local */
export async function POST() {
  const s = await supaServidor();
  const { data: { user } } = await s.auth.getUser();
  if (!user) return NextResponse.json({ erro: "Entre na sua conta." }, { status: 401 });
  const adm = supaAdmin();
  const { data: f } = await adm.from("fornecedores").select("id").eq("dono_id", user.id).maybeSingle();
  if (!f) return NextResponse.json({ erro: "Só profissionais." }, { status: 403 });
  await adm.from("mp_contas").delete().eq("fornecedor_id", f.id);
  await adm.from("fornecedores").update({ recebe_pix: false }).eq("id", f.id);
  return NextResponse.json({ ok: true });
}
