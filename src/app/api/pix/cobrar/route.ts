import { NextResponse, type NextRequest } from "next/server";
import { supaServidor } from "@/lib/supabase/server";
import { asaas, asaasConfig, ErroAsaas, hojeBR, soDigitos, supaAdmin } from "@/lib/asaas";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const erro = (msg: string, status = 400) => NextResponse.json({ erro: msg }, { status });

/** cria (ou reaproveita) a cobrança Pix de um agendamento e devolve o QR Code */
export async function POST(req: NextRequest) {
  const { reserva } = await req.json().catch(() => ({}));
  if (typeof reserva !== "string" || !/^[0-9a-f-]{36}$/i.test(reserva)) return erro("Agendamento inválido.");
  const s = await supaServidor();
  const { data: { user } } = await s.auth.getUser();
  if (!user) return erro("Entre na sua conta para pagar.", 401);
  // lido com a sessão da pessoa: o banco só mostra se o agendamento for dela
  const { data: r } = await s.from("reservas").select("id, cliente_id, fornecedor_id, servico, data, hora, status, exigido, pago, a_combinar, dur_a_combinar")
    .eq("id", reserva).maybeSingle();
  if (!r || r.cliente_id !== user.id) return erro("Agendamento não encontrado.", 404);
  if (r.status !== "pendente") return erro("O prazo de pagamento acabou e o horário foi liberado. Agende de novo.");
  const valor = Math.round((Number(r.exigido) - Number(r.pago)) * 100) / 100;
  if (valor <= 0) return erro("Nada a pagar neste agendamento.");

  const adm = supaAdmin();
  const { data: f } = await adm.from("fornecedores").select("id, nome, recebe_pix").eq("id", r.fornecedor_id).maybeSingle();
  if (!f?.recebe_pix) return NextResponse.json({ simulado: true });
  const cfg = asaasConfig();
  if (!cfg) return erro("O Pix ainda não está ligado no site. Tente mais tarde.", 503);

  // já existe uma cobrança aberta com o mesmo valor? usa a mesma
  const { data: velha } = await adm.from("cobrancas").select("id, valor, copia_cola, qr, status").eq("reserva_id", r.id).eq("status", "pendente")
    .order("criado_em", { ascending: false }).limit(1).maybeSingle();
  if (velha && Number(velha.valor) === valor) return NextResponse.json({ id: velha.id, valor, copia_cola: velha.copia_cola, qr: velha.qr, teste: cfg.teste });

  try {
    const { data: rec } = await adm.from("recebimentos").select("asaas_wallet").eq("fornecedor_id", f.id).maybeSingle();
    if (!rec) return erro("Este profissional ainda não terminou o cadastro para receber pelo Pix.");

    // cliente no Asaas (nome e CPF de quem paga)
    let cliente = (await adm.from("asaas_clientes").select("asaas_id").eq("perfil_id", user.id).maybeSingle()).data?.asaas_id as string | undefined;
    if (!cliente) {
      const { data: pf } = await adm.from("perfis").select("nome, email, telefone").eq("id", user.id).maybeSingle();
      const { data: pv } = await adm.from("perfis_privados").select("cpf").eq("id", user.id).maybeSingle();
      if (!pf || !pv?.cpf) return erro("Complete seu cadastro (CPF) para pagar pelo Pix.");
      const c = await asaas<{ id: string }>("/customers", { method: "POST", body: {
        name: pf.nome, cpfCnpj: pv.cpf, email: pf.email || undefined, mobilePhone: soDigitos(pf.telefone) || undefined,
        externalReference: user.id, notificationDisabled: true } });
      cliente = c.id;
      await adm.from("asaas_clientes").upsert({ perfil_id: user.id, asaas_id: cliente });
    }

    // comissão do AgendAqui (o resto vai para o profissional)
    const { data: cm } = await adm.from("config").select("valor").eq("chave", "comissao_pct").maybeSingle();
    const comissao = Math.min(100, Math.max(0, Number(cm?.valor) || 0));
    const [a, m, d] = String(r.data).split("-");
    const pg = await asaas<{ id: string }>("/payments", { method: "POST", body: {
      customer: cliente, billingType: "PIX", value: valor, dueDate: hojeBR(),
      description: `${r.servico} em ${d}/${m}/${a} às ${r.hora} (${f.nome})`.slice(0, 500),
      externalReference: r.id,
      ...(comissao < 100 ? { split: [{ walletId: rec.asaas_wallet, percentualValue: 100 - comissao }] } : {}),
    } });
    const qr = await asaas<{ encodedImage?: string; payload?: string }>(`/payments/${pg.id}/pixQrCode`);
    if (!qr.payload) throw new ErroAsaas("O Asaas não devolveu o código Pix.");
    const { error } = await adm.from("cobrancas").insert({ id: pg.id, reserva_id: r.id, valor, copia_cola: qr.payload, qr: qr.encodedImage || "" });
    if (error) throw error;
    // a cobrança antiga (valor diferente) não vale mais
    if (velha) {
      await adm.from("cobrancas").update({ status: "cancelada" }).eq("id", velha.id);
      asaas(`/payments/${velha.id}`, { method: "DELETE" }).catch(() => {});
    }
    return NextResponse.json({ id: pg.id, valor, copia_cola: qr.payload, qr: qr.encodedImage || "", teste: cfg.teste });
  } catch (e) {
    console.error("pix/cobrar", e);
    return erro(e instanceof ErroAsaas ? e.message : "Não foi possível gerar o Pix agora. Tente de novo.", 502);
  }
}
