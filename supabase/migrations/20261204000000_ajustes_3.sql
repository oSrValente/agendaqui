-- Ajustes de 2026-12-02 (terceira leva)

-- 1. Duração "a combinar": o cliente vê "a combinar", e a agenda reserva o tempo informado no serviço.
alter table public.servicos add column if not exists dur_a_combinar boolean not null default false;
alter table public.reservas add column if not exists dur_a_combinar boolean not null default false;

-- 2. Mais de um serviço no mesmo agendamento: a reserva guarda a lista (itens) e os totais.
alter table public.reservas add column if not exists itens jsonb not null default '[]';

-- soma os serviços escolhidos (o primeiro é o principal); ignora repetidos e de outro profissional
create or replace function public._somar_servicos(p_fornecedor uuid, p_ids uuid[],
  out nome text, out duracao int, out preco numeric, out a_combinar boolean, out dur_a_combinar boolean, out itens jsonb, out n int)
language sql stable security definer set search_path = public as $$
  with escolha as (
    select s.*, min(x.ord) as ord
      from unnest(p_ids) with ordinality as x(id, ord)
      join public.servicos s on s.id = x.id and s.fornecedor_id = p_fornecedor
     group by s.id
  )
  select string_agg(e.nome, ' + ' order by e.ord),
         coalesce(sum(e.duracao), 0)::int,
         coalesce(sum(case when e.a_combinar then 0 else e.preco end), 0),
         coalesce(bool_or(e.a_combinar), false),
         coalesce(bool_or(e.dur_a_combinar), false),
         coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'nome', e.nome, 'duracao', e.duracao,
           'preco', case when e.a_combinar then 0 else e.preco end, 'a_combinar', e.a_combinar, 'dur_a_combinar', e.dur_a_combinar) order by e.ord), '[]'),
         count(*)::int
    from escolha e
$$;

drop function if exists public.criar_reserva(uuid, uuid, date, text, uuid, text, text);
create or replace function public.criar_reserva(
  p_fornecedor uuid, p_servico uuid, p_data date, p_hora text,
  p_cliente uuid default null, p_avulso_nome text default null, p_avulso_tel text default null,
  p_extras uuid[] default '{}')
returns public.reservas
language plpgsql security definer set search_path = public as $$
declare f public.fornecedores; s public.servicos; r public.reservas; erro text; dono boolean; cliente uuid; ex numeric; prazo int;
  t record; combinar boolean;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta para agendar.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_fornecedor::text, 0));
  perform public._expirar();
  select * into f from public.fornecedores where id = p_fornecedor;
  if f.id is null then raise exception 'Profissional não encontrado.'; end if;
  select * into s from public.servicos where id = p_servico and fornecedor_id = f.id;
  if s.id is null then raise exception 'Serviço não encontrado.'; end if;
  dono := f.dono_id = auth.uid();

  if dono then
    if p_cliente is not null then
      if not exists (select 1 from public.reservas x where x.fornecedor_id = f.id and x.cliente_id = p_cliente) then
        raise exception 'Cliente não encontrado na sua lista.'; end if;
      cliente := p_cliente;
    elsif length(trim(coalesce(p_avulso_nome, ''))) = 0 then
      raise exception 'Informe o nome do cliente.';
    end if;
  else
    if not exists (select 1 from public.perfis where id = auth.uid()) then
      raise exception 'Complete seu cadastro antes de agendar.'; end if;
    cliente := auth.uid();
  end if;

  select * into t from public._somar_servicos(f.id, array[s.id] || coalesce(p_extras, '{}'));
  erro := public._validar_horario(f, p_data, p_hora, t.duracao, null);
  if erro is not null then raise exception '%', erro; end if;

  combinar := t.a_combinar or t.dur_a_combinar;
  ex := case when dono or combinar then 0 else public._exigido(f, t.preco) end;
  select (valor::text)::int into prazo from public.config where chave = 'prazo_pagamento_min';

  insert into public.reservas (fornecedor_id, cliente_id, avulso_nome, avulso_tel, servico_id, servico, duracao, preco, a_combinar, dur_a_combinar, itens,
                               data, hora, status, exigido, pago, expira_em)
  values (f.id, cliente,
    case when cliente is null then trim(p_avulso_nome) end,
    case when cliente is null then nullif(trim(coalesce(p_avulso_tel, '')), '') end,
    s.id, t.nome, t.duracao, t.preco, t.a_combinar, t.dur_a_combinar, t.itens, p_data, p_hora,
    case when ex > 0 or (combinar and not dono) then 'pendente' else 'ativa' end, ex, 0,
    case when ex > 0 then now() + make_interval(mins => coalesce(prazo, 30)) end)
  returning * into r;
  return r;
end $$;

drop function if exists public.remarcar_reserva(uuid, uuid, date, text);
create or replace function public.remarcar_reserva(p_reserva uuid, p_servico uuid, p_data date, p_hora text, p_extras uuid[] default null)
returns public.reservas
language plpgsql security definer set search_path = public as $$
declare r public.reservas; f public.fornecedores; s public.servicos; erro text; dono boolean; inicio timestamp; t record; manter boolean;
begin
  select * into r from public.reservas where id = p_reserva;
  if r.id is null then raise exception 'Reserva não encontrada.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(r.fornecedor_id::text, 0));
  perform public._expirar();
  select * into r from public.reservas where id = p_reserva;
  select * into f from public.fornecedores where id = r.fornecedor_id;
  dono := f.dono_id = auth.uid();
  if not dono and r.cliente_id is distinct from auth.uid() then raise exception 'Você não pode mudar esta reserva.'; end if;
  if not public._viva(r) then raise exception 'Esta reserva não está mais ativa.'; end if;
  inicio := r.data + public._min(r.hora) * interval '1 minute';
  if inicio <= public._agora_br() then raise exception 'Este horário já passou.'; end if;
  if not dono then
    if not f.rem_permite then raise exception 'Este profissional não permite remarcar pelo app. Fale com ele pelo WhatsApp.'; end if;
    if inicio - public._agora_br() < make_interval(hours => f.rem_horas) then
      raise exception 'O prazo para remarcar acabou (até %h antes).', f.rem_horas; end if;
  end if;
  -- mesmo serviço e sem lista nova: só muda dia e hora, mantendo os serviços e valores
  manter := p_extras is null and p_servico is not distinct from r.servico_id;
  if manter then
    erro := public._validar_horario(f, p_data, p_hora, r.duracao, r.id);
    if erro is not null then raise exception '%', erro; end if;
    update public.reservas set data = p_data, hora = p_hora where id = r.id returning * into r;
    return r;
  end if;
  select * into s from public.servicos where id = p_servico and fornecedor_id = f.id;
  if s.id is null then raise exception 'Serviço não encontrado.'; end if;
  select * into t from public._somar_servicos(f.id, array[s.id] || coalesce(p_extras, '{}'));
  erro := public._validar_horario(f, p_data, p_hora, t.duracao, r.id);
  if erro is not null then raise exception '%', erro; end if;
  update public.reservas set servico_id = s.id, servico = t.nome, duracao = t.duracao, preco = t.preco,
         a_combinar = t.a_combinar, dur_a_combinar = t.dur_a_combinar, itens = t.itens,
         data = p_data, hora = p_hora,
         exigido = case when status = 'pendente' then (case when t.a_combinar or t.dur_a_combinar then 0 else public._exigido(f, t.preco) end) else exigido end
   where id = r.id returning * into r;
  return r;
end $$;

grant execute on function public.criar_reserva(uuid, uuid, date, text, uuid, text, text, uuid[]) to authenticated;
grant execute on function public.remarcar_reserva(uuid, uuid, date, text, uuid[]) to authenticated;
revoke execute on function public._somar_servicos(uuid, uuid[]) from public, anon;

-- informar_pagamento: duração a combinar também é confirmada pelo profissional
create or replace function public.informar_pagamento(p_reserva uuid) returns public.reservas
language plpgsql security definer set search_path = public as $$
declare r public.reservas; sim boolean;
begin
  select (valor::text)::boolean into sim from public.config where chave = 'pagamento_simulado';
  if not coalesce(sim, false) then raise exception 'O pagamento é confirmado automaticamente pelo Pix.'; end if;
  perform public._expirar();
  select * into r from public.reservas where id = p_reserva and cliente_id = auth.uid();
  if r.id is null then raise exception 'Reserva não encontrada.'; end if;
  if r.a_combinar or r.dur_a_combinar then raise exception 'Este agendamento é confirmado pelo profissional.'; end if;
  if r.status <> 'pendente' then raise exception 'O prazo de pagamento acabou e o horário foi liberado. Agende de novo.'; end if;
  update public.reservas set status = 'ativa', pago = exigido where id = r.id returning * into r;
  return r;
end $$;
