-- 15/12/2026 (thread "Ajustar agendamento, perfil e serviços")
-- 1) o cliente só agenda pagando antes: sinal de 50% ou valor integral. Só o profissional agenda sem pagamento.
-- 2) "Preço a combinar" sai; "Duração a combinar" continua, mas agora também paga antes.
-- 3) A opção "Só pelo WhatsApp" sai: todo agendamento é pelo site.
-- 4) O profissional escolhe se mostra o local e o contato na página.

-- 1) regra de pagamento: "Confirmar na hora" vira sinal de 50%; todo sinal passa a ser 50%
update public.fornecedores set pag_modo = 'parcial', pag_percentual = 50 where pag_modo = 'nenhum';
update public.fornecedores set pag_percentual = 50 where pag_modo = 'parcial' and pag_percentual <> 50;
alter table public.fornecedores alter column pag_modo set default 'parcial';
alter table public.fornecedores alter column pag_percentual set default 50;

-- quem ainda não ligou o Mercado Pago: true = o cliente não agenda pelo site (vê o WhatsApp); false = paga no local
insert into public.config (chave, valor) values ('exige_pagamento_online', 'true'::jsonb) on conflict (chave) do nothing;

create or replace function public._exigido(f public.fornecedores, preco numeric) returns numeric
language sql stable security definer set search_path = public as $$
  select case
    when not coalesce((select (valor::text)::boolean from public.config where chave = 'pagamentos_ativos'), true) then 0
    when not f.recebe_pix and not coalesce((select (valor::text)::boolean from public.config where chave = 'pagamento_simulado'), true) then 0
    when f.pag_modo = 'integral' then preco
    when f.pag_modo = 'parcial' then round(preco * f.pag_percentual / 100.0, 2)
    else round(preco * 50 / 100.0, 2)
  end
$$;

-- 2) preço a combinar sai (o serviço precisa ter preço)
update public.servicos set a_combinar = false where a_combinar;

-- 3) todo agendamento pelo site
update public.fornecedores set agenda_online = true where not agenda_online;

-- 4) mostrar ou esconder local e contato na página
alter table public.fornecedores add column if not exists mostrar_local boolean not null default true;
alter table public.fornecedores add column if not exists mostrar_contato boolean not null default true;
grant select (mostrar_local, mostrar_contato) on public.fornecedores to anon;

-- criar_reserva: o cliente sempre paga antes (se o profissional não recebe on-line, não agenda pelo site);
-- duração a combinar paga normalmente; só preço a combinar (serviços antigos) fica sem cobrança.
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
    if coalesce((select (valor::text)::boolean from public.config where chave = 'pagamentos_ativos'), true)
       and coalesce((select (valor::text)::boolean from public.config where chave = 'exige_pagamento_online'), true)
       and not f.recebe_pix then
      raise exception 'Este profissional ainda não ativou o pagamento on-line. Fale com ele pelo WhatsApp.'; end if;
    if not exists (select 1 from public.perfis where id = auth.uid()) then
      raise exception 'Complete seu cadastro antes de agendar.'; end if;
    cliente := auth.uid();
  end if;

  select * into t from public._somar_servicos(f.id, array[s.id] || coalesce(p_extras, '{}'));
  erro := public._validar_horario(f, p_data, p_hora, t.duracao, null);
  if erro is not null then raise exception '%', erro; end if;

  combinar := t.a_combinar;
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
