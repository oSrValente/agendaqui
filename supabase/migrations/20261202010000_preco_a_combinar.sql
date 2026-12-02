-- Preço "a combinar" nos serviços (e copiado para a reserva).
-- Um serviço a combinar não cobra sinal nem pagamento antecipado: a reserva é confirmada na hora.
alter table public.servicos add column if not exists a_combinar boolean not null default false;
alter table public.reservas add column if not exists a_combinar boolean not null default false;

create or replace function public.criar_reserva(
  p_fornecedor uuid, p_servico uuid, p_data date, p_hora text,
  p_cliente uuid default null, p_avulso_nome text default null, p_avulso_tel text default null)
returns public.reservas
language plpgsql security definer set search_path = public as $$
declare f public.fornecedores; s public.servicos; r public.reservas; erro text; dono boolean; cliente uuid; ex numeric; prazo int;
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

  erro := public._validar_horario(f, p_data, p_hora, s.duracao, null);
  if erro is not null then raise exception '%', erro; end if;

  ex := case when dono or s.a_combinar then 0 else public._exigido(f, s.preco) end;
  select (valor::text)::int into prazo from public.config where chave = 'prazo_pagamento_min';

  insert into public.reservas (fornecedor_id, cliente_id, avulso_nome, avulso_tel, servico_id, servico, duracao, preco, a_combinar, data, hora, status, exigido, pago, expira_em)
  values (f.id, cliente,
    case when cliente is null then trim(p_avulso_nome) end,
    case when cliente is null then nullif(trim(coalesce(p_avulso_tel, '')), '') end,
    s.id, s.nome, s.duracao, case when s.a_combinar then 0 else s.preco end, s.a_combinar, p_data, p_hora,
    case when ex > 0 then 'pendente' else 'ativa' end, ex, 0,
    case when ex > 0 then now() + make_interval(mins => coalesce(prazo, 30)) end)
  returning * into r;
  return r;
end $$;

create or replace function public.remarcar_reserva(p_reserva uuid, p_servico uuid, p_data date, p_hora text)
returns public.reservas
language plpgsql security definer set search_path = public as $$
declare r public.reservas; f public.fornecedores; s public.servicos; erro text; dono boolean; inicio timestamp;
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
  select * into s from public.servicos where id = p_servico and fornecedor_id = f.id;
  if s.id is null then raise exception 'Serviço não encontrado.'; end if;
  erro := public._validar_horario(f, p_data, p_hora, s.duracao, r.id);
  if erro is not null then raise exception '%', erro; end if;
  update public.reservas set servico_id = s.id, servico = s.nome, duracao = s.duracao,
         preco = case when s.a_combinar then 0 else s.preco end, a_combinar = s.a_combinar,
         data = p_data, hora = p_hora,
         exigido = case when status = 'pendente' then (case when s.a_combinar then 0 else public._exigido(f, s.preco) end) else exigido end
   where id = r.id returning * into r;
  return r;
end $$;

