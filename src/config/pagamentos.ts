/**
 * Interruptor dos pagamentos (Pix, sinal, pagamento integral).
 * Pausado em 05/12/2026 enquanto o CNPJ é regularizado.
 *
 * Para religar:
 * 1. mude para `true` aqui (ou defina NEXT_PUBLIC_PAGAMENTOS_ATIVOS=1 na Vercel);
 * 2. no banco, rode: update public.config set valor = 'true' where chave = 'pagamentos_ativos';
 *
 * Desligado, todo agendamento é confirmado na hora e o pagamento é combinado no local.
 * As regras de cada profissional (sinal, integral, chave Pix) continuam guardadas no banco.
 */
export const PAGAMENTOS_ATIVOS = process.env.NEXT_PUBLIC_PAGAMENTOS_ATIVOS === "1" || false;
