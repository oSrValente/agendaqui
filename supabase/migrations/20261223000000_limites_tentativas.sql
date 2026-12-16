-- 16/12/2026 (segurança, item 7): limite de tentativas no banco.
-- 1) tabela "limites": cada tentativa vira uma linha (chave + hora). Ninguém lê nem grava direto, só as funções abaixo.
-- 2) verificar_cadastro (tela Criar conta): limite por IP e não diz mais se um E-MAIL já tem conta
--    (o Supabase responde de forma genérica). Telefone e CPF continuam únicos, então o aviso fica, mas com limite.
-- 3) criar_reserva: cliente pode ter no máximo 3 agendamentos aguardando pagamento ao mesmo tempo
--    e criar no máximo 10 agendamentos por hora (evita alguém travar a agenda de um profissional).

create table if not exists public.limites (
  chave text not null,
  em timestamptz not null default now()
);
create index if not exists limites_chave_em on public.limites (chave, em);
alter table public.limites enable row level security;
revoke all on public.limites from public, anon, authenticated;

-- IP de quem chamou (o Supabase repassa no cabeçalho x-forwarded-for)
create or replace function public._ip()
returns text language sql stable set search_path = public as $$
  select nullif(trim(split_part(coalesce(nullif(current_setting('request.headers', true), '')::json->>'x-forwarded-for', ''), ',', 1)), '')
$$;
revoke all on function public._ip() from public, anon, authenticated;

-- conta a tentativa; passou do máximo na janela => erro
create or replace function public._limite(p_chave text, p_max int, p_janela interval)
returns void language plpgsql security definer set search_path = public as $$
begin
  if random() < 0.02 then delete from public.limites where em < now() - interval '2 days'; end if;
  if (select count(*) from public.limites where chave = p_chave and em > now() - p_janela) >= p_max then
    raise exception 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.';
  end if;
  insert into public.limites (chave) values (p_chave);
end $$;
revoke all on function public._limite(text, int, interval) from public, anon, authenticated;

create or replace function public.verificar_cadastro(p_email text, p_tel text, p_cpf text)
returns text[] language plpgsql security definer set search_path = public as $$
declare out text[] := '{}'; e text := lower(trim(coalesce(p_email, ''))); t text := public._digitos(p_tel); c text := public._digitos(p_cpf);
  ip text := public._ip();
begin
  if auth.uid() is not null then perform public._limite('cad:u:' || auth.uid(), 20, interval '10 minutes');
  elsif ip is not null then perform public._limite('cad:ip:' || ip, 15, interval '10 minutes');
  else perform public._limite('cad:sem-ip', 300, interval '10 minutes'); end if;
  perform public._liberar_pendentes(e, t, c);
  -- e-mail: sem aviso aqui (não revela quem tem conta). O Supabase trata o e-mail repetido com resposta genérica.
  if t <> '' and exists (select 1 from public.perfis p where p.telefone_digitos = t and p.id is distinct from auth.uid()) then
    out := array_append(out, 'Este telefone já está ligado a outra conta.'::text); end if;
  if c <> '' and exists (select 1 from public.perfis_privados p where p.cpf = c and p.id is distinct from auth.uid()) then
    out := array_append(out, 'Este CPF ou CNPJ já está ligado a outra conta.'::text); end if;
  return out;
end $$;

create or replace function public.criar_reserva(p_fornecedor uuid, p_servico uuid, p_data date, p_hora text, p_cliente uuid default null, p_avulso_nome text default null, p_avulso_tel text default null, p_extras uuid[] default '{}')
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
    -- limites anti-abuso (só para clientes; o profissional agenda à vontade na própria agenda)
    if (select count(*) from public.reservas x where x.cliente_id = cliente and x.status = 'pendente') >= 3 then
      raise exception 'Você já tem 3 agendamentos aguardando pagamento. Pague ou cancele um deles antes de marcar outro.'; end if;
    perform public._limite('reserva:' || cliente, 10, interval '1 hour');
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
-- agendar exige conta: visitante sem login não chama mais a função
revoke all on function public.criar_reserva(uuid, uuid, date, text, uuid, text, text, uuid[]) from public, anon;
grant execute on function public.criar_reserva(uuid, uuid, date, text, uuid, text, text, uuid[]) to authenticated;
