-- Avaliações com estrelas (07/12/2026)
-- Depois de um atendimento concluído (agendamento confirmado cujo horário já terminou),
-- o cliente dá de 1 a 5 estrelas e, se quiser, um comentário. Uma avaliação por agendamento;
-- o cliente pode mudar ou apagar a dele. A média e o total ficam guardados no profissional
-- (fornecedores.nota_media / nota_qtd) para aparecer na busca sem consulta extra.

create table if not exists public.avaliacoes (
  id uuid primary key default gen_random_uuid(),
  reserva_id uuid not null unique references public.reservas(id) on delete cascade,
  fornecedor_id uuid not null references public.fornecedores(id) on delete cascade,
  cliente_id uuid references public.perfis(id) on delete set null,
  nota int not null check (nota between 1 and 5),
  comentario text not null default '' check (length(comentario) <= 600),
  criado_em timestamptz not null default now(),
  editado_em timestamptz
);
create index if not exists avaliacoes_fornecedor on public.avaliacoes (fornecedor_id, criado_em desc);
create index if not exists avaliacoes_cliente on public.avaliacoes (cliente_id);

alter table public.avaliacoes enable row level security;
-- o cliente vê as dele; o profissional vê as que recebeu. O público lê pela função avaliacoes_do_fornecedor
-- (sem expor o id de quem avaliou). Gravar, só pelas funções abaixo.
drop policy if exists "avaliação: cliente lê as suas" on public.avaliacoes;
create policy "avaliação: cliente lê as suas" on public.avaliacoes for select using (cliente_id = auth.uid());
drop policy if exists "avaliação: profissional lê as recebidas" on public.avaliacoes;
create policy "avaliação: profissional lê as recebidas" on public.avaliacoes for select
  using (exists (select 1 from public.fornecedores f where f.id = fornecedor_id and f.dono_id = auth.uid()));

alter table public.fornecedores add column if not exists nota_media numeric(2, 1);
alter table public.fornecedores add column if not exists nota_qtd int not null default 0;
-- quem não entrou na conta também vê a nota na busca
grant select (nota_media, nota_qtd) on public.fornecedores to anon;

-- o dono não pode mexer na própria nota: só o recálculo muda essas colunas
create or replace function public._proteger_fornecedor() returns trigger
language plpgsql as $$
begin
  new.dono_id := old.dono_id;
  new.slug := old.slug;
  new.criado_em := old.criado_em;
  if coalesce(current_setting('app.recalcular_nota', true), '') <> '1' then
    new.nota_media := old.nota_media;
    new.nota_qtd := old.nota_qtd;
  end if;
  return new;
end $$;

create or replace function public._recalcular_nota(p_fornecedor uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform set_config('app.recalcular_nota', '1', true);
  update public.fornecedores f
     set nota_qtd = coalesce(a.qtd, 0), nota_media = a.media
    from (select count(*)::int qtd, round(avg(nota)::numeric, 1) media from public.avaliacoes where fornecedor_id = p_fornecedor) a
   where f.id = p_fornecedor;
  perform set_config('app.recalcular_nota', '', true);
end $$;
revoke all on function public._recalcular_nota(uuid) from public, anon, authenticated;

create or replace function public._avaliacoes_mudou() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public._recalcular_nota(coalesce(new.fornecedor_id, old.fornecedor_id));
  return null;
end $$;
drop trigger if exists avaliacoes_mudou on public.avaliacoes;
create trigger avaliacoes_mudou after insert or update or delete on public.avaliacoes
  for each row execute function public._avaliacoes_mudou();

-- avaliar (ou mudar a avaliação de) um atendimento concluído
create or replace function public.avaliar(p_reserva uuid, p_nota int, p_comentario text default '')
returns public.avaliacoes
language plpgsql security definer set search_path = public as $$
declare r public.reservas; a public.avaliacoes; agora timestamp := now() at time zone 'America/Sao_Paulo';
begin
  if auth.uid() is null then raise exception 'Entre na sua conta para avaliar.'; end if;
  if p_nota is null or p_nota not between 1 and 5 then raise exception 'Escolha de 1 a 5 estrelas.'; end if;
  select * into r from public.reservas where id = p_reserva;
  if not found or r.cliente_id is distinct from auth.uid() then raise exception 'Só quem foi atendido pode avaliar.'; end if;
  if exists (select 1 from public.fornecedores where id = r.fornecedor_id and dono_id = auth.uid()) then
    raise exception 'Você não pode avaliar o seu próprio negócio.'; end if;
  if r.status <> 'ativa' then raise exception 'Só dá para avaliar um agendamento confirmado.'; end if;
  if r.data + (r.hora || ':00')::time + make_interval(mins => r.duracao) > agora then
    raise exception 'Você poderá avaliar depois do atendimento.'; end if;
  insert into public.avaliacoes (reserva_id, fornecedor_id, cliente_id, nota, comentario)
  values (r.id, r.fornecedor_id, auth.uid(), p_nota, left(trim(coalesce(p_comentario, '')), 600))
  on conflict (reserva_id) do update set nota = excluded.nota, comentario = excluded.comentario, editado_em = now()
  returning * into a;
  return a;
end $$;
revoke all on function public.avaliar(uuid, int, text) from public, anon;
grant execute on function public.avaliar(uuid, int, text) to authenticated;

create or replace function public.apagar_avaliacao(p_reserva uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.avaliacoes where reserva_id = p_reserva and cliente_id = auth.uid();
end $$;
revoke all on function public.apagar_avaliacao(uuid) from public, anon;
grant execute on function public.apagar_avaliacao(uuid) to authenticated;

-- avaliações públicas de um profissional: primeiro nome e foto de quem avaliou, sem telefone nem id
create or replace function public.avaliacoes_do_fornecedor(p_fornecedor uuid, p_limite int default 50)
returns table (id uuid, nota int, comentario text, criado_em timestamptz, servico text, nome text, foto text)
language sql stable security definer set search_path = public as $$
  select a.id, a.nota, a.comentario, a.criado_em, r.servico,
         coalesce(nullif(split_part(trim(p.nome), ' ', 1), ''), 'Cliente'), coalesce(p.foto, '')
    from public.avaliacoes a
    join public.reservas r on r.id = a.reserva_id
    left join public.perfis p on p.id = a.cliente_id
   where a.fornecedor_id = p_fornecedor
   order by a.criado_em desc
   limit least(greatest(coalesce(p_limite, 50), 1), 200)
$$;
grant execute on function public.avaliacoes_do_fornecedor(uuid, int) to anon, authenticated;
