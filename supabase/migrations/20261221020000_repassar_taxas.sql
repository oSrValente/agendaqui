-- O profissional pode repassar as taxas (Mercado Pago + AgendAqui) ao cliente (15/12/2026).
-- Nesse caso o preço que o cliente vê e paga já vem com as taxas somadas (nada aparece separado).
-- O profissional continua cadastrando o preço dele; o banco aplica o "fator" nos agendamentos feitos pelo cliente.
alter table public.fornecedores add column if not exists repassa_taxas boolean not null default false;
grant select (repassa_taxas) on public.fornecedores to anon;

-- taxas do Mercado Pago (em %): Pix e cartão de crédito (recebimento na hora)
insert into public.config (chave, valor) values ('taxa_mp_pix', '0.99'), ('taxa_mp_cartao', '4.98')
on conflict (chave) do nothing;

-- quanto multiplicar o preço para o cliente: 1 / (1 - (taxa do site + taxa do Mercado Pago))
-- usa a taxa do cartão se o profissional aceita cartão, senão a do Pix. Também aparece como campo "fator_cliente" no site.
create or replace function public.fator_cliente(f public.fornecedores) returns numeric
language sql stable security definer set search_path = public as $$
  select case when not coalesce(f.repassa_taxas, false) or not coalesce(f.recebe_pix, false) then 1::numeric
    else 1 / (1 - (
      coalesce((select (valor::text)::numeric from public.config where chave = 'comissao_pct'), 0)
      + coalesce((select (valor::text)::numeric from public.config
                   where chave = case when coalesce(f.aceita_cartao, true) then 'taxa_mp_cartao' else 'taxa_mp_pix' end), 0)
    ) / 100) end
$$;
grant execute on function public.fator_cliente(public.fornecedores) to anon, authenticated;

-- agendamento feito pelo próprio cliente: preço, valor a pagar e itens já com as taxas
create or replace function public._preco_com_taxas() returns trigger
language plpgsql security definer set search_path = public as $$
declare f public.fornecedores; k numeric;
begin
  if new.cliente_id is null or new.cliente_id is distinct from auth.uid() then return new; end if;
  if tg_op = 'UPDATE' and new.preco is not distinct from old.preco then return new; end if;
  select * into f from public.fornecedores where id = new.fornecedor_id;
  if f.dono_id = auth.uid() then return new; end if;
  k := public.fator_cliente(f);
  if k <= 1 then return new; end if;
  new.preco := round(new.preco * k, 2);
  if tg_op = 'INSERT' or new.exigido is distinct from old.exigido then new.exigido := round(new.exigido * k, 2); end if;
  if new.itens is not null and jsonb_typeof(new.itens) = 'array' then
    new.itens := (select coalesce(jsonb_agg(case when i ? 'preco' then jsonb_set(i, '{preco}', to_jsonb(round((i->>'preco')::numeric * k, 2))) else i end), '[]'::jsonb)
                  from jsonb_array_elements(new.itens) i);
  end if;
  return new;
end $$;

drop trigger if exists reservas_preco_com_taxas on public.reservas;
create trigger reservas_preco_com_taxas before insert or update of preco on public.reservas
  for each row execute function public._preco_com_taxas();
