import "server-only"; // segredos: o build falha se algum arquivo do navegador importar este
import { supaAdmin } from "@/lib/supabase/admin";
import { mp, tokenDo } from "@/lib/mp";

/**
 * Devolve pelo Mercado Pago o que foi pago numa reserva cancelada que o banco marcou para devolver
 * (profissional cancelou, ou cliente cancelou com a antecedência de remarcação).
 * Pode ser chamada várias vezes: só devolve cobranças ainda "paga".
 * Devolve "devolvida", "nada" (não há o que devolver) ou "falhou".
 */
export async function devolverReserva(reserva: string): Promise<"devolvida" | "nada" | "falhou"> {
  const adm = supaAdmin();
  const { data: r } = await adm.from("reservas").select("id, fornecedor_id, status, devolver, devolvido_em").eq("id", reserva).maybeSingle();
  if (!r || r.status !== "cancelada" || !r.devolver || r.devolvido_em) return "nada";
  const { data: cobs } = await adm.from("cobrancas").select("id").eq("reserva_id", r.id).eq("provedor", "mp").eq("status", "paga");
  if (!cobs?.length) {
    // nada foi pago pelo site (ex.: o profissional marcou como pago à mão): não há o que devolver
    await adm.from("reservas").update({ devolver: false }).eq("id", r.id);
    return "nada";
  }
  const token = await tokenDo(r.fornecedor_id);
  if (!token) return "falhou";
  let falhou = false;
  for (const c of cobs) {
    try {
      await mp(token, `/v1/payments/${c.id}/refunds`, { method: "POST", body: {}, idem: "devolve-" + c.id });
      await adm.from("cobrancas").update({ status: "devolvida" }).eq("id", c.id);
    } catch (e) {
      console.error("mp/devolver", c.id, e);
      falhou = true;
    }
  }
  if (falhou) return "falhou";
  await adm.from("reservas").update({ devolvido_em: new Date().toISOString() }).eq("id", r.id);
  return "devolvida";
}

/** tenta de novo as devoluções que ficaram para trás (rodada diária) */
export async function devolverPendentes() {
  const { data } = await supaAdmin().from("reservas").select("id").eq("status", "cancelada").eq("devolver", true)
    .is("devolvido_em", null).limit(50);
  let feitas = 0;
  for (const r of data || []) if ((await devolverReserva(r.id)) === "devolvida") feitas++;
  return feitas;
}
