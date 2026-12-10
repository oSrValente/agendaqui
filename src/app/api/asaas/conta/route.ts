import { NextResponse, type NextRequest } from "next/server";
import { supaServidor } from "@/lib/supabase/server";
import { asaas, asaasConfig, ErroAsaas, soDigitos, supaAdmin } from "@/lib/asaas";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const erro = (msg: string, status = 400) => NextResponse.json({ erro: msg }, { status });
const TIPOS = new Set(["MEI", "LIMITED", "INDIVIDUAL", "ASSOCIATION"]);

/** o site já está ligado ao Asaas? (para a aba Regras e pagamento) */
// 10/12/2026: Asaas desligado (troca pelo Mercado Pago). Não abre mais contas novas.
const ASAAS_DESLIGADO = true;

export async function GET() {
  const cfg = asaasConfig();
  return NextResponse.json({ ligado: !!cfg && !ASAAS_DESLIGADO, teste: !!cfg?.teste });
}

/** cria a subconta Asaas do profissional, onde cai o dinheiro dos Pix dele */
export async function POST(req: NextRequest) {
  const cfg = asaasConfig();
  if (!cfg || ASAAS_DESLIGADO) return erro("O recebimento pelo Pix ainda não está ligado no site.", 503);
  const s = await supaServidor();
  const { data: { user } } = await s.auth.getUser();
  if (!user) return erro("Entre na sua conta.", 401);
  const b = await req.json().catch(() => ({}));
  const adm = supaAdmin();
  const { data: f } = await adm.from("fornecedores").select("id, nome, recebe_pix").eq("dono_id", user.id).maybeSingle();
  if (!f) return erro("Só profissionais cadastram conta de recebimento.", 403);
  const { data: ja } = await adm.from("recebimentos").select("fornecedor_id").eq("fornecedor_id", f.id).maybeSingle();
  if (ja) return erro("Sua conta de recebimento já está cadastrada.");

  const { data: pf } = await adm.from("perfis").select("nome, email, telefone").eq("id", user.id).maybeSingle();
  const { data: pv } = await adm.from("perfis_privados").select("cpf, nascimento").eq("id", user.id).maybeSingle();
  if (!pf || !pv) return erro("Complete seu cadastro antes.");
  const doc = pv.cpf as string;
  const pj = doc.length === 14;
  const t = (k: string, max = 120) => String(b?.[k] ?? "").trim().slice(0, max);
  const email = t("email") || pf.email;
  const cep = soDigitos(t("cep"));
  const renda = Number(String(b?.renda ?? "").replace(/\./g, "").replace(",", "."));
  const nasc = t("nascimento") || pv.nascimento || "";
  const tipo = t("tipo");
  if (!/^\S+@\S+\.\S+$/.test(email)) return erro("Informe um e-mail válido.");
  if (cep.length !== 8) return erro("Informe o CEP com 8 números.");
  if (!t("endereco") || !t("numero", 20) || !t("bairro")) return erro("Preencha endereço, número e bairro.");
  if (!(renda > 0)) return erro(pj ? "Informe o faturamento mensal." : "Informe a renda mensal.");
  if (!pj && !/^\d{4}-\d{2}-\d{2}$/.test(nasc)) return erro("Informe a data de nascimento.");
  if (pj && !TIPOS.has(tipo)) return erro("Escolha o tipo da empresa.");

  try {
    const c = await asaas<{ id: string; walletId: string }>("/accounts", { method: "POST", body: {
      name: t("nome") || (pj ? f.nome : pf.nome), email, cpfCnpj: doc,
      ...(pj ? { companyType: tipo } : { birthDate: nasc }),
      mobilePhone: soDigitos(pf.telefone), incomeValue: renda,
      address: t("endereco"), addressNumber: t("numero", 20), complement: t("complemento") || undefined,
      province: t("bairro"), postalCode: cep,
    } });
    if (!c.walletId) throw new ErroAsaas("O Asaas não devolveu a carteira da conta.");
    const { error } = await adm.from("recebimentos").insert({ fornecedor_id: f.id, asaas_conta: c.id, asaas_wallet: c.walletId, email });
    if (error) throw error;
    const { error: e2 } = await adm.from("fornecedores").update({ recebe_pix: true }).eq("id", f.id);
    if (e2) throw e2;
    return NextResponse.json({ ok: true, email });
  } catch (e) {
    console.error("asaas/conta", e);
    return erro(e instanceof ErroAsaas ? e.message : "Não foi possível criar a conta agora. Tente de novo.", 502);
  }
}
