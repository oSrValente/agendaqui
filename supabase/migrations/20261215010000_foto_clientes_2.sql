-- Ajustes 12b: a foto de perfil vale mais que a do Google
-- Quem já colocou uma foto no site (inclusive a foto de profissional) usa essa foto.
-- A foto do Google só fica enquanto a pessoa não tiver colocado nenhuma.

-- 1) profissionais que já tinham foto no site e receberam a do Google: volta a foto do site
update public.perfis p
   set foto = f.foto
  from public.fornecedores f
 where f.dono_id = p.id and coalesce(f.foto, '') <> ''
   and (coalesce(p.foto, '') = '' or p.foto like 'https://lh3.googleusercontent.com/%');

-- 2) daqui em diante: quando o profissional troca a foto, a foto de perfil acompanha
--    (se ela ainda for a do Google, estiver vazia ou for a foto antiga do profissional)
create or replace function public._foto_do_profissional()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.foto, '') <> '' and new.foto is distinct from (case when tg_op = 'UPDATE' then old.foto end) then
    update public.perfis
       set foto = new.foto
     where id = new.dono_id
       and (coalesce(foto, '') = '' or foto like 'https://lh3.googleusercontent.com/%'
            or (tg_op = 'UPDATE' and foto = old.foto));
  end if;
  return new;
end $$;

drop trigger if exists fornecedores_foto_perfil on public.fornecedores;
create trigger fornecedores_foto_perfil after insert or update of foto on public.fornecedores
  for each row execute function public._foto_do_profissional();
