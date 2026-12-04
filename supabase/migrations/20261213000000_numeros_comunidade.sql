-- Números da comunidade (página de busca sem filtros)
-- Conta só quem já confirmou o e-mail. "clientes" = contas sem negócio cadastrado.
create or replace function public.numeros_comunidade() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'profissionais', (select count(*) from public.fornecedores),
    'clientes', (select count(*) from public.perfis p
                 join auth.users u on u.id = p.id
                 where u.email_confirmed_at is not null
                   and not exists (select 1 from public.fornecedores f where f.dono_id = p.id))
  )
$$;
revoke execute on function public.numeros_comunidade() from public;
grant execute on function public.numeros_comunidade() to anon, authenticated;
