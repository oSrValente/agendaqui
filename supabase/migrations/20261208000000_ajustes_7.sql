-- Ajustes 7: agendar on-line ou só pelo WhatsApp; "Sou cliente" pode ser desmarcado sem sair da lista do profissional.

-- 1) o profissional escolhe se aceita agendamento on-line
alter table public.fornecedores add column if not exists agenda_online boolean not null default true;
grant select (agenda_online) on public.fornecedores to anon;
-- quem não entrou na conta não vê o endereço, mas precisa saber se existe um
alter table public.fornecedores add column if not exists tem_endereco boolean generated always as (coalesce(endereco, '') <> '') stored;
grant select (tem_endereco) on public.fornecedores to anon;

-- 2) "Sou cliente": a linha fica (o profissional continua vendo a pessoa na lista),
--    e "ativo" diz se o profissional aparece em "Meus profissionais" do cliente
alter table public.vinculos add column if not exists ativo boolean not null default true;
grant update (ativo) on public.vinculos to authenticated;
drop policy if exists "vinculos: cliente muda" on public.vinculos;
create policy "vinculos: cliente muda" on public.vinculos for update
  using (cliente_id = auth.uid()) with check (cliente_id = auth.uid());

-- 3) o profissional também pode agendar quem marcou "Sou cliente"; e quem só agenda pelo WhatsApp recusa agendamento on-line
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
      if not exists (select 1 from public.reservas x where x.fornecedor_id = f.id and x.cliente_id = p_cliente)
         and not exists (select 1 from public.vinculos v where v.fornecedor_id = f.id and v.cliente_id = p_cliente) then
        raise exception 'Cliente não encontrado na sua lista.'; end if;
      cliente := p_cliente;
    elsif length(trim(coalesce(p_avulso_nome, ''))) = 0 then
      raise exception 'Informe o nome do cliente.';
    end if;
  else
    if not f.agenda_online then raise exception 'Este profissional só agenda pelo WhatsApp.'; end if;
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
