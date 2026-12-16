import { NextResponse, type NextRequest } from "next/server";
import { supaServidor } from "@/lib/supabase/server";
import { conferirPagamentoMP } from "@/lib/mp";

export const dynamic = "force-dynamic";

/** a tela de pagamento pergunta de tempos em tempos se o Pix já caiu */
export async function GET(req: NextRequest) {
  const id = new URL(req.url).searchParams.get("c") || "";
  if (!/^[\w-]{4,80}$/.test(id)) return NextResponse.json({ status: "desconhecida" }, { status: 400 });
  const s = await supaServidor();
  const { data: { user } } = await s.auth.getUser();
  if (!user) return NextResponse.json({ status: "desconhecida" }, { status: 401 });
  // só quem pode ver a cobrança (cliente ou profissional) pergunta por ela
  const { data: c } = await s.from("cobrancas").select("id, provedor, status, reservas(fornecedor_id)").eq("id", id).maybeSingle();
  if (!c) return NextResponse.json({ status: "desconhecida" }, { status: 404 });
  try {
    if (c.provedor === "mp") {
      if (c.status !== "pendente") return NextResponse.json({ status: c.status });
      const forn = (c.reservas as unknown as { fornecedor_id: string } | null)?.fornecedor_id || "";
      return NextResponse.json(await conferirPagamentoMP(forn, id));
    }
    // cobranças antigas de outro provedor (Asaas, desligado): só o que está gravado no banco
    return NextResponse.json({ status: c.status });
  }
  catch (e) { console.error("pix/status", e); return NextResponse.json({ status: "pendente" }); }
}
