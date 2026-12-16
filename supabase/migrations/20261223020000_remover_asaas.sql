-- 16/12/2026: Asaas removido de vez (decisão do Valente). Pagamentos só pelo Mercado Pago.
-- A cobrança antiga do Asaas continua em "cobrancas" como histórico.
drop table if exists public.asaas_clientes;
drop table if exists public.recebimentos;
alter table public.cobrancas alter column provedor set default 'mp';
