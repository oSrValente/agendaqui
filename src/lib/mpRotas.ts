import "server-only"; // segredos: o build falha se algum arquivo do navegador importar este
import { NextResponse } from "next/server";
import { supaServidor } from "@/lib/supabase/server";
import { supaAdmin } from "@/lib/supabase/admin";

export const erro = (msg: string, status = 400) => NextResponse.json({ erro: msg }, { status });

/** agendamento do cliente logado, pronto para pagar (ou uma resposta de erro) */
export async function reservaParaPagar(reserva: unknown) {
  if (typeof reserva !== "string" || !/^[0-9a-f-]{36}$/i.test(reserva)) return { falha: erro("Agendamento inválido.") };
  const s = await supaServidor();
  const { data: { user } } = await s.auth.getUser();
  if (!user) return { falha: erro("Entre na sua conta para pagar.", 401) };
  const { data: r } = await s.from("reservas").select("id, cliente_id, fornecedor_id, servico, data, hora, status, preco, exigido, pago, expira_em").eq("id", reserva).maybeSingle();
  if (!r || r.cliente_id !== user.id) return { falha: erro("Agendamento não encontrado.", 404) };
  if (r.status !== "pendente") return { falha: erro("O prazo de pagamento acabou e o horário foi liberado. Agende de novo.") };
  const valor = Math.round((Number(r.exigido) - Number(r.pago)) * 100) / 100;
  if (valor <= 0) return { falha: erro("Nada a pagar neste agendamento.") };
  const adm = supaAdmin();
  const { data: f } = await adm.from("fornecedores").select("id, nome, recebe_pix, aceita_cartao, repassa_taxas").eq("id", r.fornecedor_id).maybeSingle();
  const { data: pf } = await adm.from("perfis").select("nome, email").eq("id", user.id).maybeSingle();
  const { data: pv } = await adm.from("perfis_privados").select("cpf").eq("id", user.id).maybeSingle();
  const [a, m, d] = String(r.data).split("-");
  const descricao = `${r.servico} em ${d}/${m}/${a} às ${r.hora}`.slice(0, 250);
  return { r, f, valor, user, nome: pf?.nome || "", email: pf?.email || user.email || "", cpf: (pv?.cpf as string) || "", descricao };
}

/** data no formato que o Mercado Pago pede, no fuso de Brasília */
export function dataMP(ms: number) {
  const d = new Date(ms - 3 * 3600000);
  return d.toISOString().slice(0, 23) + "-03:00";
}
