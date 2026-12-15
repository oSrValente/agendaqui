import { NextResponse, type NextRequest } from "next/server";
import { supaAdmin } from "@/lib/asaas";
import { cobrancaDe, ErroMP, mp, SITE, tokenDo } from "@/lib/mp";
import { dataMP, erro, reservaParaPagar } from "@/lib/mpRotas";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

type Pix = { id: number; point_of_interaction?: { transaction_data?: { qr_code?: string; qr_code_base64?: string } } };

/** cria (ou reaproveita) o Pix do agendamento na conta Mercado Pago do profissional */
export async function POST(req: NextRequest) {
  const { reserva } = await req.json().catch(() => ({}));
  const x = await reservaParaPagar(reserva);
  if ("falha" in x) return x.falha;
  const { r, f, valor } = x;
  if (!f?.recebe_pix) return NextResponse.json({ simulado: true });
  const adm = supaAdmin();
  const { data: velha } = await adm.from("cobrancas").select("id, valor, copia_cola, qr").eq("reserva_id", r.id).eq("status", "pendente")
    .eq("provedor", "mp").eq("tipo", "pix").order("criado_em", { ascending: false }).limit(1).maybeSingle();
  const preco = Number(r.preco) || valor;
  const { total, comissao, taxas } = await cobrancaDe(f, preco, valor, "pix");
  const cartao = f.aceita_cartao === false ? null : (await cobrancaDe(f, preco, valor, "cartao")).total;
  const extra = { servico: valor, taxas, cartao };
  if (velha && Number(velha.valor) === total) return NextResponse.json({ id: velha.id, valor: total, copia_cola: velha.copia_cola, qr: velha.qr, ...extra });
  try {
    const token = await tokenDo(f.id);
    if (!token) return erro("Este profissional precisa ligar de novo a conta Mercado Pago.");
    if (!x.cpf || !x.email) return erro("Complete seu cadastro (CPF e e-mail) para pagar pelo Pix.");
    const expira = Math.max(new Date(r.expira_em || 0).getTime(), Date.now() + 31 * 60000);
    const p = await mp<Pix>(token, "/v1/payments", { method: "POST", idem: `pix-${r.id}-${total}`, body: {
      transaction_amount: total, payment_method_id: "pix", description: x.descricao, external_reference: r.id,
      notification_url: `${SITE}/api/mp/webhook?f=${f.id}`, date_of_expiration: dataMP(expira),
      payer: { email: x.email, first_name: x.nome.split(" ")[0] || undefined, identification: { type: x.cpf.length === 14 ? "CNPJ" : "CPF", number: x.cpf } },
      ...(comissao > 0 ? { application_fee: comissao } : {}),
    } });
    const td = p.point_of_interaction?.transaction_data;
    if (!td?.qr_code) throw new ErroMP("O Mercado Pago não devolveu o código Pix.");
    const id = String(p.id);
    const { error } = await adm.from("cobrancas").upsert({ id, reserva_id: r.id, valor: total, copia_cola: td.qr_code, qr: td.qr_code_base64 || "", provedor: "mp", tipo: "pix" });
    if (error) throw error;
    if (velha) await adm.from("cobrancas").update({ status: "cancelada" }).eq("id", velha.id);
    return NextResponse.json({ id, valor: total, copia_cola: td.qr_code, qr: td.qr_code_base64 || "", ...extra });
  } catch (e) {
    console.error("mp/pix", e);
    return erro(e instanceof ErroMP ? e.message : "Não foi possível gerar o Pix agora. Tente de novo.", 502);
  }
}
