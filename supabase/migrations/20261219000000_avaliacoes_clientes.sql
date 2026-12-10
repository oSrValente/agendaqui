-- Avaliação de clientes (10/12/2026)
-- Depois de um atendimento concluído, o profissional dá de 1 a 5 estrelas ao cliente.
-- É anônima: ninguém vê quem avaliou, só a média e o total. Não tem comentário (um texto poderia
-- entregar quem escreveu). O profissional vê só as notas que ele mesmo deu.

create table if not exists public.avaliacoes_clientes (
  id uuid primary key default gen_random_uuid(),
  reserva_id uuid not null unique references public.reservas(id) on delete cascade,
  fornecedor_id uuid not null references public.fornecedores(id) on delete cascade,
  cliente_id uuid not null references public.perfis(id) on delete cascade,
  nota int not null check (nota between 1 and 5),
  criado_em timestamptz not null default now(),
  editado_em timestamptz
);
create index if not exists avaliacoes_clientes_cliente on public.avaliacoes_clientes (cliente_id);
create index if not exists avaliacoes_clientes_fornecedor on public.avaliacoes_clientes (fornecedor_id);

alter table public.avaliacoes_clientes enable row level security;
-- o profissional lê só as notas que ele deu; o cliente NÃO lê a tabela (veria quem avaliou).
drop policy if exists "aval. cliente: profissional lê as que deu" on public.avaliacoes_clientes;
create policy "aval. cliente: profissional lê as que deu" on public.avaliacoes_clientes for select
  using (fornecedor_id = public._meu_fornecedor());
revoke all on public.avaliacoes_clientes from anon;
grant select on public.avaliacoes_clientes to authenticated;

-- avaliar (ou mudar a nota de) um cliente num atendimento concluído
create or replace function public.avaliar_cliente(p_reserva uuid, p_nota int)
returns public.avaliacoes_clientes
language plpgsql security definer set search_path = public as $$
declare r public.reservas; a public.avaliacoes_clientes; agora timestamp := now() at time zone 'America/Sao_Paulo';
begin
  if auth.uid() is null then raise exception 'Entre na sua conta para avaliar.'; end if;
  if p_nota is null or p_nota not between 1 and 5 then raise exception 'Escolha de 1 a 5 estrelas.'; end if;
  select * into r from public.reservas where id = p_reserva;
  if not found or r.fornecedor_id is distinct from public._meu_fornecedor() then raise exception 'Só o profissional do atendimento pode avaliar o cliente.'; end if;
  if r.cliente_id is null then raise exception 'Só dá para avaliar clientes com cadastro no app.'; end if;
  if r.cliente_id = auth.uid() then raise exception 'Você não pode avaliar a si mesmo.'; end if;
  if r.status <> 'ativa' then raise exception 'Só dá para avaliar um agendamento confirmado.'; end if;
  if r.data + (r.hora || ':00')::time + make_interval(mins => r.duracao) > agora then
    raise exception 'Você poderá avaliar depois do atendimento.'; end if;
  insert into public.avaliacoes_clientes (reserva_id, fornecedor_id, cliente_id, nota)
  values (r.id, r.fornecedor_id, r.cliente_id, p_nota)
  on conflict (reserva_id) do update set nota = excluded.nota, editado_em = now()
  returning * into a;
  return a;
end $$;
revoke all on function public.avaliar_cliente(uuid, int) from public, anon;
grant execute on function public.avaliar_cliente(uuid, int) to authenticated;

create or replace function public.apagar_avaliacao_cliente(p_reserva uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.avaliacoes_clientes where reserva_id = p_reserva and fornecedor_id = public._meu_fornecedor();
end $$;
revoke all on function public.apagar_avaliacao_cliente(uuid) from public, anon;
grant execute on function public.apagar_avaliacao_cliente(uuid) to authenticated;

-- média e total de cada cliente, sem dizer quem avaliou.
-- Quem pode ver: o próprio cliente e os profissionais com quem ele já agendou.
create or replace function public.notas_clientes(p_clientes uuid[])
returns table (cliente_id uuid, media numeric, qtd int)
language sql stable security definer set search_path = public as $$
  select a.cliente_id, round(avg(a.nota)::numeric, 1), count(*)::int
    from public.avaliacoes_clientes a
   where a.cliente_id = any (p_clientes)
     and (a.cliente_id = auth.uid() or public._e_meu_cliente(a.cliente_id))
   group by a.cliente_id
$$;
revoke all on function public.notas_clientes(uuid[]) from public, anon;
grant execute on function public.notas_clientes(uuid[]) to authenticated;
