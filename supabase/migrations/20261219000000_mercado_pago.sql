-- Pagamentos pelo Mercado Pago (Pix e cartão), na conta do próprio profissional.
-- Cada profissional liga a conta Mercado Pago dele pelo site (OAuth). O dinheiro cai direto para ele;
-- a comissão do AgendAqui (config comissao_pct) sai automática de cada pagamento.
-- fornecedores.recebe_pix passa a significar "recebe online" (Pix ou cartão).
-- Só o servidor do site grava aqui (chave service_role). As chaves ficam cifradas.

-- 1) conta Mercado Pago ligada pelo profissional (ninguém lê pelo navegador)
create table if not exists public.mp_contas (
  fornecedor_id uuid primary key references public.fornecedores(id) on delete cascade,
  mp_user_id text not null,
  access_token text not null,      -- cifrado
  refresh_token text not null,     -- cifrado
  public_key text not null default '',
  expira_em timestamptz not null,
  ligado_em timestamptz not null default now()
);
alter table public.mp_contas enable row level security;

-- 2) cobranças: agora de dois provedores e dois tipos
alter table public.cobrancas add column if not exists provedor text not null default 'asaas';
alter table public.cobrancas add column if not exists tipo text not null default 'pix';
alter table public.cobrancas drop constraint if exists cobrancas_provedor_check;
alter table public.cobrancas add constraint cobrancas_provedor_check check (provedor in ('asaas', 'mp'));
alter table public.cobrancas drop constraint if exists cobrancas_tipo_check;
alter table public.cobrancas add constraint cobrancas_tipo_check check (tipo in ('pix', 'cartao'));
alter table public.cobrancas alter column copia_cola set default '';

-- 3) o Asaas foi desligado em 10/12: quem tinha conta lá volta a receber no local até ligar o Mercado Pago
--    (já feito no banco; repetido aqui para o histórico)
-- update public.fornecedores set recebe_pix = false where not exists (select 1 from public.mp_contas m where m.fornecedor_id = id);
