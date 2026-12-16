import { NextResponse } from "next/server";
import { supaServidor } from "@/lib/supabase/server";
import { supaAdmin } from "@/lib/supabase/admin";
import { mpConfig } from "@/lib/mp";

export const dynamic = "force-dynamic";

/** o site está ligado ao Mercado Pago? e o profissional logado já ligou a conta dele? */
export async function GET() {
  const ligado = !!mpConfig();
  const s = await supaServidor();
  const { data: { user } } = await s.auth.getUser();
  if (!user || !ligado) return NextResponse.json({ ligado, conectado: false });
  const adm = supaAdmin();
  const { data: f } = await adm.from("fornecedores").select("id").eq("dono_id", user.id).maybeSingle();
  const { data: c } = f ? await adm.from("mp_contas").select("ligado_em").eq("fornecedor_id", f.id).maybeSingle() : { data: null };
  return NextResponse.json({ ligado, conectado: !!c, desde: c?.ligado_em || null });
}
