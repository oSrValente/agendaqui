-- Ajustes 5: "Sou cliente" e excluir conta.

-- 1) cliente que se declarou cliente de um profissional (sem precisar agendar)
create table if not exists public.vinculos (
  cliente_id uuid not null references public.perfis(id) on delete cascade,
  fornecedor_id uuid not null references public.fornecedores(id) on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (cliente_id, fornecedor_id)
);
alter table public.vinculos enable row level security;
revoke all on public.vinculos from anon;
grant select, insert, delete on public.vinculos to authenticated;

drop policy if exists "vinculos: ver" on public.vinculos;
create policy "vinculos: ver" on public.vinculos for select
  using (cliente_id = auth.uid() or fornecedor_id = public._meu_fornecedor());
drop policy if exists "vinculos: cliente marca" on public.vinculos;
create policy "vinculos: cliente marca" on public.vinculos for insert
  with check (cliente_id = auth.uid() and fornecedor_id is distinct from public._meu_fornecedor());
drop policy if exists "vinculos: cliente desmarca" on public.vinculos;
create policy "vinculos: cliente desmarca" on public.vinculos for delete
  using (cliente_id = auth.uid());

-- o profissional também vê o perfil (nome, telefone, foto, cidade) de quem marcou "Sou cliente"
create or replace function public._e_meu_cliente(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.reservas r where r.cliente_id = p and r.fornecedor_id = public._meu_fornecedor())
      or exists (select 1 from public.vinculos v where v.cliente_id = p and v.fornecedor_id = public._meu_fornecedor())
$$;

-- 2) excluir a própria conta
-- Os agendamentos futuros como cliente são cancelados e, no histórico do profissional,
-- ficam com o nome e o telefone da pessoa. O negócio (se tiver) é apagado junto.
create or replace function public.excluir_conta() returns void
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); pf public.perfis;
begin
  if u is null then raise exception 'Entre na sua conta.'; end if;
  select * into pf from public.perfis where id = u;
  update public.reservas set status = 'cancelada', cancelado_por = 'cliente'
   where cliente_id = u and status in ('ativa', 'pendente') and (data > (now() at time zone 'America/Sao_Paulo')::date
      or (data = (now() at time zone 'America/Sao_Paulo')::date and hora >= to_char(now() at time zone 'America/Sao_Paulo', 'HH24:MI')));
  if pf.id is not null then
    update public.reservas set avulso_nome = coalesce(avulso_nome, pf.nome), avulso_tel = coalesce(avulso_tel, pf.telefone)
     where cliente_id = u;
  end if;
  delete from auth.users where id = u;
end $$;
revoke execute on function public.excluir_conta() from public, anon;
grant execute on function public.excluir_conta() to authenticated;
