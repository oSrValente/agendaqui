-- Ajustes 4: descrição nos serviços, quantidade no agendamento e ligação com a Google Agenda.

-- 1) descrição do serviço
alter table public.servicos add column if not exists descricao text not null default '';
alter table public.servicos drop constraint if exists servicos_descricao_tam;
alter table public.servicos add constraint servicos_descricao_tam check (char_length(descricao) <= 300);

-- 2) quantidade: o mesmo serviço pode vir repetido na lista; cada repetição conta uma unidade
create or replace function public._somar_servicos(p_fornecedor uuid, p_ids uuid[],
  out nome text, out duracao int, out preco numeric, out a_combinar boolean, out dur_a_combinar boolean, out itens jsonb, out n int)
language sql stable security definer set search_path = public as $$
  with escolha as (
    select s.*, min(x.ord) as ord, count(*)::int as qtd
      from unnest(p_ids) with ordinality as x(id, ord)
      join public.servicos s on s.id = x.id and s.fornecedor_id = p_fornecedor
     group by s.id
  )
  select string_agg(case when e.qtd > 1 then e.qtd || 'x ' else '' end || e.nome, ' + ' order by e.ord),
         coalesce(sum(e.duracao * e.qtd), 0)::int,
         coalesce(sum(case when e.a_combinar then 0 else e.preco * e.qtd end), 0),
         coalesce(bool_or(e.a_combinar), false),
         coalesce(bool_or(e.dur_a_combinar), false),
         coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'nome', e.nome, 'duracao', e.duracao, 'qtd', e.qtd,
           'preco', case when e.a_combinar then 0 else e.preco end, 'a_combinar', e.a_combinar, 'dur_a_combinar', e.dur_a_combinar) order by e.ord), '[]'),
         count(*)::int
    from escolha e
$$;
revoke execute on function public._somar_servicos(uuid, uuid[]) from public, anon;

-- 3) Google Agenda
-- A chave de acesso fica cifrada pelo servidor do site (só ele sabe abrir) e ninguém lê esta tabela direto.
create table if not exists public.google_contas (
  perfil_id uuid primary key references public.perfis(id) on delete cascade,
  email text not null default '',
  token text not null,
  criado_em timestamptz not null default now()
);
alter table public.google_contas enable row level security;
revoke all on public.google_contas from anon, authenticated;

-- qual evento da Google Agenda corresponde a cada agendamento, para cada pessoa
create table if not exists public.google_eventos (
  reserva_id uuid not null references public.reservas(id) on delete cascade,
  perfil_id uuid not null references public.perfis(id) on delete cascade,
  evento_id text not null,
  primary key (reserva_id, perfil_id)
);
alter table public.google_eventos enable row level security;
revoke all on public.google_eventos from anon, authenticated;

-- e-mail da Google Agenda ligada (para mostrar na tela)
create or replace function public.google_status() returns text
language sql stable security definer set search_path = public as $$
  select email from public.google_contas where perfil_id = auth.uid()
$$;

create or replace function public.google_salvar(p_email text, p_token text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.'; end if;
  insert into public.google_contas (perfil_id, email, token) values (auth.uid(), coalesce(p_email, ''), p_token)
  on conflict (perfil_id) do update set email = excluded.email, token = excluded.token, criado_em = now();
end $$;

create or replace function public.google_desconectar() returns text
language plpgsql security definer set search_path = public as $$
declare t text;
begin
  delete from public.google_contas where perfil_id = auth.uid() returning token into t;
  delete from public.google_eventos where perfil_id = auth.uid();
  return t;
end $$;

-- dados de um agendamento para mandar à Google Agenda das duas pessoas.
-- Só quem faz parte do agendamento pode pedir. As chaves vêm cifradas.
create or replace function public.google_dados_reserva(p_reserva uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r public.reservas; f public.fornecedores; cli text; pessoas jsonb;
begin
  select * into r from public.reservas where id = p_reserva;
  if r.id is null then return null; end if;
  select * into f from public.fornecedores where id = r.fornecedor_id;
  if auth.uid() is distinct from r.cliente_id and auth.uid() is distinct from f.dono_id then return null; end if;
  select coalesce(p.nome, r.avulso_nome, 'Cliente') into cli from (select 1) x left join public.perfis p on p.id = r.cliente_id;
  select coalesce(jsonb_agg(jsonb_build_object('perfil_id', g.perfil_id, 'token', g.token,
           'papel', case when g.perfil_id = f.dono_id then 'profissional' else 'cliente' end, 'evento_id', e.evento_id)), '[]')
    into pessoas
    from public.google_contas g
    left join public.google_eventos e on e.reserva_id = r.id and e.perfil_id = g.perfil_id
   where g.perfil_id in (f.dono_id, r.cliente_id);
  return jsonb_build_object('id', r.id, 'servico', r.servico, 'data', r.data, 'hora', r.hora, 'duracao', r.duracao, 'status', r.status,
    'cliente', cli, 'cliente_tel', coalesce((select telefone from public.perfis where id = r.cliente_id), r.avulso_tel, ''),
    'profissional', f.nome, 'prof_tel', f.telefone,
    'local', concat_ws(', ', nullif(f.endereco, ''), f.cidade || '/' || f.uf), 'pessoas', pessoas);
end $$;

create or replace function public.google_marcar_evento(p_reserva uuid, p_perfil uuid, p_evento text) returns void
language plpgsql security definer set search_path = public as $$
declare r public.reservas; dono uuid;
begin
  select * into r from public.reservas where id = p_reserva;
  if r.id is null then return; end if;
  select dono_id into dono from public.fornecedores where id = r.fornecedor_id;
  if auth.uid() is distinct from r.cliente_id and auth.uid() is distinct from dono then return; end if;
  if p_perfil not in (dono, r.cliente_id) then return; end if;
  if p_evento is null then delete from public.google_eventos where reserva_id = p_reserva and perfil_id = p_perfil;
  else insert into public.google_eventos values (p_reserva, p_perfil, p_evento)
       on conflict (reserva_id, perfil_id) do update set evento_id = excluded.evento_id; end if;
end $$;

-- a chave guardada deixou de valer (a pessoa tirou o acesso no Google): desliga
create or replace function public.google_token_invalido(p_perfil uuid, p_reserva uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_perfil = auth.uid() or exists (select 1 from public.reservas r join public.fornecedores f on f.id = r.fornecedor_id
      where r.id = p_reserva and (auth.uid() in (r.cliente_id, f.dono_id)) and p_perfil in (r.cliente_id, f.dono_id)) then
    delete from public.google_contas where perfil_id = p_perfil;
  end if;
end $$;

revoke execute on function public.google_status() from public, anon;
revoke execute on function public.google_salvar(text, text) from public, anon;
revoke execute on function public.google_desconectar() from public, anon;
revoke execute on function public.google_dados_reserva(uuid) from public, anon;
revoke execute on function public.google_marcar_evento(uuid, uuid, text) from public, anon;
revoke execute on function public.google_token_invalido(uuid, uuid) from public, anon;
grant execute on function public.google_status() to authenticated;
grant execute on function public.google_salvar(text, text) to authenticated;
grant execute on function public.google_desconectar() to authenticated;
grant execute on function public.google_dados_reserva(uuid) to authenticated;
grant execute on function public.google_marcar_evento(uuid, uuid, text) to authenticated;
grant execute on function public.google_token_invalido(uuid, uuid) to authenticated;
