import { NextResponse, type NextRequest } from "next/server";
import { cobrancaDe, ErroMP, mp, SITE, tokenDo } from "@/lib/mp";
import { dataMP, erro, reservaParaPagar } from "@/lib/mpRotas";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** abre o pagamento com cartão no Mercado Pago (página segura deles), na conta do profissional */
export async function POST(req: NextRequest) {
  const { reserva } = await req.json().catch(() => ({}));
  const x = await reservaParaPagar(reserva);
  if ("falha" in x) return x.falha;
  const { r, f, valor } = x;
  if (!f?.recebe_pix) return erro("Este profissional não recebe pagamento online.");
  if (f.aceita_cartao === false) return erro("Este profissional recebe só por Pix.");
  try {
    const token = await tokenDo(f.id);
    if (!token) return erro("Este profissional precisa ligar de novo a conta Mercado Pago.");
    const { total, comissao } = await cobrancaDe(f, Number(r.preco) || valor, valor, "cartao");
    const volta = `${SITE}/api/mp/retorno?f=${f.id}`;
    const expira = Math.max(new Date(r.expira_em || 0).getTime(), Date.now() + 15 * 60000);
    const pref = await mp<{ init_point: string }>(token, "/checkout/preferences", { method: "POST", body: {
      items: [{ id: r.id, title: x.descricao, description: f.nome, quantity: 1, unit_price: total, currency_id: "BRL" }],
      payer: { email: x.email || undefined, name: x.nome || undefined },
      external_reference: r.id,
      notification_url: `${SITE}/api/mp/webhook?f=${f.id}`,
      back_urls: { success: volta, pending: volta, failure: volta },
      auto_return: "approved",
      payment_methods: { excluded_payment_types: [{ id: "ticket" }, { id: "atm" }] },
      statement_descriptor: "AGENDAQUI",
      expires: true, expiration_date_to: dataMP(expira),
      ...(comissao > 0 ? { marketplace_fee: comissao } : {}),
    } });
    if (!pref.init_point) throw new ErroMP("O Mercado Pago não devolveu o link de pagamento.");
    return NextResponse.json({ url: pref.init_point });
  } catch (e) {
    console.error("mp/cartao", e);
    return erro(e instanceof ErroMP ? e.message : "Não foi possível abrir o pagamento com cartão. Tente de novo.", 502);
  }
}
