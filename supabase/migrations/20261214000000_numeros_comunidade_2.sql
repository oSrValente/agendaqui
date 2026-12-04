-- Números da comunidade, versão 2: profissionais também contam como clientes
-- e entra o total de agendamentos feitos (sem os cancelados e expirados).
create or replace function public.numeros_comunidade() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'profissionais', (select count(*) from public.fornecedores),
    'clientes', (select count(*) from public.perfis p
                 join auth.users u on u.id = p.id
                 where u.email_confirmed_at is not null),
    'agendamentos', (select count(*) from public.reservas where status in ('ativa', 'pendente'))
  )
$$;
revoke execute on function public.numeros_comunidade() from public;
grant execute on function public.numeros_comunidade() to anon, authenticated;
