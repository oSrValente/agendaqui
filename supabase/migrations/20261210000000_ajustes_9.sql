-- Ajustes 9: conta criada e nunca confirmada (e-mail digitado errado) não pode prender o telefone e o CPF.
-- Quando alguém se cadastra com o mesmo telefone, CPF ou e-mail de uma conta que nunca confirmou o e-mail
-- nem entrou no site, essa conta abandonada é apagada para liberar os dados.

create or replace function public._liberar_pendentes(e text, t text, c text) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from auth.users u
   where u.email_confirmed_at is null and u.last_sign_in_at is null
     and u.id is distinct from auth.uid()
     and ((e <> '' and lower(u.email) = e)
       or (t <> '' and exists (select 1 from public.perfis p where p.id = u.id and p.telefone_digitos = t))
       or (c <> '' and exists (select 1 from public.perfis_privados pp where pp.id = u.id and pp.cpf = c)))
     and not exists (select 1 from public.reservas r where r.cliente_id = u.id)
     and not exists (select 1 from public.reservas r join public.fornecedores f on f.id = r.fornecedor_id where f.dono_id = u.id);
end $$;
revoke execute on function public._liberar_pendentes(text, text, text) from public, anon, authenticated;

create or replace function public.verificar_cadastro(p_email text, p_tel text, p_cpf text)
returns text[]
language plpgsql volatile security definer set search_path = public as $$
declare out text[] := '{}'; e text := lower(trim(coalesce(p_email, ''))); t text := public._digitos(p_tel); c text := public._digitos(p_cpf);
begin
  perform public._liberar_pendentes(e, t, c);
  if e <> '' and exists (select 1 from auth.users u where lower(u.email) = e and u.id is distinct from auth.uid()) then
    out := array_append(out, 'Este e-mail já está ligado a outra conta.'::text); end if;
  if t <> '' and exists (select 1 from public.perfis p where p.telefone_digitos = t and p.id is distinct from auth.uid()) then
    out := array_append(out, 'Este telefone já está ligado a outra conta.'::text); end if;
  if c <> '' and exists (select 1 from public.perfis_privados p where p.cpf = c and p.id is distinct from auth.uid()) then
    out := array_append(out, 'Este CPF ou CNPJ já está ligado a outra conta.'::text); end if;
  return out;
end $$;
