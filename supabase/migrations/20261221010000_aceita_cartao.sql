-- O profissional escolhe receber só por Pix ou por Pix e cartão (15/12/2026)
alter table public.fornecedores add column if not exists aceita_cartao boolean not null default true;
grant select (aceita_cartao) on public.fornecedores to anon;
-- taxa do AgendAqui: 1,01% do valor total do agendamento
update public.config set valor = '1.01' where chave = 'comissao_pct';
