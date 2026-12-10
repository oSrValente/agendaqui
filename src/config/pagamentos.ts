/**
 * Interruptor dos pagamentos (Pix, sinal, pagamento integral).
 * Pausado em 05/12/2026 enquanto o CNPJ é regularizado; religado em 10/12/2026 com o Pix pelo Asaas.
 *
 * Para pausar de novo:
 * 1. defina NEXT_PUBLIC_PAGAMENTOS_ATIVOS=0 na Vercel (ou mude aqui);
 * 2. no banco, rode: update public.config set valor = 'false' where chave = 'pagamentos_ativos';
 *
 * Desligado, todo agendamento é confirmado na hora e o pagamento é combinado no local.
 * As regras de cada profissional (sinal, integral, chave Pix) continuam guardadas no banco.
 */
export const PAGAMENTOS_ATIVOS = process.env.NEXT_PUBLIC_PAGAMENTOS_ATIVOS !== "0";
