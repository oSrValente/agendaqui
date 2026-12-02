-- Corrige verificar_cadastro: `out || 'texto'` era lido como array literal ("malformed array literal").
create or replace function public.verificar_cadastro(p_email text, p_tel text, p_cpf text)
returns text[]
language plpgsql stable security definer set search_path = public as $$
declare out text[] := '{}'; e text := lower(trim(coalesce(p_email, ''))); t text := public._digitos(p_tel); c text := public._digitos(p_cpf);
begin
  if e <> '' and exists (select 1 from auth.users u where lower(u.email) = e and u.id is distinct from auth.uid()) then
    out := array_append(out, 'Este e-mail já está ligado a outra conta.'::text); end if;
  if t <> '' and exists (select 1 from public.perfis p where p.telefone_digitos = t and p.id is distinct from auth.uid()) then
    out := array_append(out, 'Este telefone já está ligado a outra conta.'::text); end if;
  if c <> '' and exists (select 1 from public.perfis_privados p where p.cpf = c and p.id is distinct from auth.uid()) then
    out := array_append(out, 'Este CPF já está ligado a outra conta.'::text); end if;
  return out;
end $$;
