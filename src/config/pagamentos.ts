/**
 * Interruptor dos pagamentos (Pix, sinal, pagamento integral).
 * Pausado em 05/12/2026 enquanto o CNPJ é regularizado; religado em 10/12/2026; desde então os pagamentos são pelo Mercado Pago.
 *
 * Para pausar de novo:
 * 1. defina NEXT_PUBLIC_PAGAMENTOS_ATIVOS=0 na Vercel (ou mude aqui);
 * 2. no banco, rode: update public.config set valor = 'false' where chave = 'pagamentos_ativos';
 *
 * Desligado, todo agendamento é confirmado na hora e o pagamento é combinado no local.
 * As regras de cada profissional (sinal, integral, chave Pix) continuam guardadas no banco.
 */
export const PAGAMENTOS_ATIVOS = process.env.NEXT_PUBLIC_PAGAMENTOS_ATIVOS !== "0";

/**
 * 15/12/2026: o cliente só agenda pagando antes (sinal de 50% ou integral); só o profissional agenda sem pagamento.
 * true: quem ainda não ligou o Mercado Pago não recebe agendamento do cliente pelo site (aparece o WhatsApp).
 * false: até ligar o Mercado Pago, o cliente agenda e paga no local.
 */
export const EXIGE_PAGAMENTO_ONLINE = true;
