-- Ajustes 11
-- "Horários a cada": por padrão segue o serviço mais rápido (intervalo_auto = true),
-- mas o profissional pode escolher outro tempo (intervalo_auto = false, vale "intervalo").
alter table public.fornecedores add column if not exists intervalo_auto boolean not null default true;

-- libera mais opções de tempo (de 5 min a 12 h, de 5 em 5)
do $$
declare c record;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.fornecedores'::regclass and contype = 'c'
             and pg_get_constraintdef(oid) ilike '%intervalo%'
  loop
    execute format('alter table public.fornecedores drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.fornecedores add constraint fornecedores_intervalo_check
  check (intervalo between 5 and 720 and intervalo % 5 = 0);

grant select (intervalo_auto) on public.fornecedores to anon;

create or replace function public._passo(p_fornecedor uuid, p_padrao int) returns int
language sql stable security definer set search_path = public as $$
  select greatest(5, case
    when coalesce((select intervalo_auto from public.fornecedores where id = p_fornecedor), true)
      then coalesce((select min(duracao) from public.servicos where fornecedor_id = p_fornecedor), p_padrao, 30)
    else coalesce(p_padrao, 30)
  end)
$$;
revoke execute on function public._passo(uuid, int) from public, anon;
