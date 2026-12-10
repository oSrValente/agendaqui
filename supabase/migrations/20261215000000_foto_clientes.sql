-- Ajustes 12: foto dos clientes
-- Quem entra com o Google ganha a foto da conta Google como foto de perfil
-- (só se ainda não tiver foto). Dá para trocar ou remover em "Editar perfil".

create or replace function public._foto_google()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.foto, '') = '' then
    select coalesce(nullif(u.raw_user_meta_data->>'avatar_url', ''), nullif(u.raw_user_meta_data->>'picture', ''), '')
      into new.foto from auth.users u where u.id = new.id;
    new.foto := coalesce(new.foto, '');
  end if;
  return new;
end $$;

drop trigger if exists perfis_foto_google on public.perfis;
create trigger perfis_foto_google before insert on public.perfis
  for each row execute function public._foto_google();

-- contas que já existem e estão sem foto
update public.perfis p
   set foto = coalesce(nullif(u.raw_user_meta_data->>'avatar_url', ''), nullif(u.raw_user_meta_data->>'picture', ''))
  from auth.users u
 where u.id = p.id and coalesce(p.foto, '') = ''
   and coalesce(nullif(u.raw_user_meta_data->>'avatar_url', ''), nullif(u.raw_user_meta_data->>'picture', '')) is not null;
