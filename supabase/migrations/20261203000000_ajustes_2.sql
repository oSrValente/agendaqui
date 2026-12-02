-- Ajustes de 2026-12-02 (segunda leva)

-- 1. Cada profissional escolhe de quanto em quanto tempo saem os horários e o tempo mínimo de um serviço.
alter table public.fornecedores add column if not exists intervalo int not null default 30 check (intervalo in (10, 15, 20, 30, 40, 45, 60, 90, 120));
alter table public.fornecedores add column if not exists dur_min int not null default 15 check (dur_min between 5 and 240);

-- 2. Um profissional pode estar em mais de uma categoria (categoria continua sendo a principal).
alter table public.fornecedores add column if not exists categorias text[] not null default '{}';
update public.fornecedores set categorias = array[categoria] where categorias = '{}';
create index if not exists fornecedores_categorias on public.fornecedores using gin (categorias);
-- mantém as duas colunas coerentes: a primeira categoria da lista é a principal
create or replace function public._categorias() returns trigger
language plpgsql as $$
begin
  if coalesce(array_length(new.categorias, 1), 0) = 0 then new.categorias := array[new.categoria];
  else new.categoria := new.categorias[1]; end if;
  return new;
end $$;
drop trigger if exists fornecedores_categorias on public.fornecedores;
create trigger fornecedores_categorias before insert or update of categoria, categorias on public.fornecedores
  for each row execute function public._categorias();

-- 3. Cadastro com CNPJ no lugar do CPF (o campo cpf guarda um ou outro).
create or replace function public._cnpj_valido(c text) returns boolean
language plpgsql immutable as $$
declare s int; d int; i int; p int[] := array[6,5,4,3,2,9,8,7,6,5,4,3,2]; k int;
begin
  if c !~ '^\d{14}$' or c ~ '^(\d)\1{13}$' then return false; end if;
  foreach k in array array[12, 13] loop
    s := 0;
    for i in 1..k loop s := s + substr(c, i, 1)::int * p[i + 13 - k]; end loop;
    d := s % 11; d := case when d < 2 then 0 else 11 - d end;
    if d <> substr(c, k + 1, 1)::int then return false; end if;
  end loop;
  return true;
end $$;
alter table public.perfis_privados drop constraint if exists perfis_privados_cpf_check;
alter table public.perfis_privados add constraint perfis_privados_cpf_check check (cpf ~ '^(\d{11}|\d{14})$');

create or replace function public._criar_perfil(p_id uuid, p_email text, p_login text, m jsonb)
returns void
language plpgsql security definer set search_path = public as $$
declare cpf text := public._digitos(m->>'cpf'); tel text := trim(coalesce(m->>'telefone', ''));
begin
  if exists (select 1 from public.perfis where id = p_id) then return; end if;
  if length(trim(coalesce(m->>'nome', ''))) < 3 then raise exception 'Informe o nome completo.'; end if;
  if length(public._digitos(tel)) not between 10 and 11 then raise exception 'Digite o telefone com DDD.'; end if;
  if not (public._cpf_valido(cpf) or public._cnpj_valido(cpf)) then raise exception 'CPF ou CNPJ inválido. Confira os números.'; end if;
  if coalesce(m->>'uf', '') = '' or coalesce(m->>'cidade', '') = '' then raise exception 'Escolha a sua cidade.'; end if;

  insert into public.perfis (id, nome, profissao, uf, cidade, telefone, email, login)
  values (p_id, trim(m->>'nome'), trim(coalesce(m->>'profissao', '')), m->>'uf', m->>'cidade', tel, lower(p_email), coalesce(p_login, 'email'));
  insert into public.perfis_privados (id, cpf, nascimento)
  values (p_id, cpf, nullif(m->>'nascimento', '')::date);

  if m->>'tipo' = 'prof' then
    if length(trim(coalesce(m->>'negocio', ''))) = 0 then raise exception 'Informe o nome do negócio.'; end if;
    insert into public.fornecedores (dono_id, slug, nome, categoria, categorias, uf, cidade, endereco, descricao, telefone, maps_link, horarios)
    values (p_id, public._slug(m->>'negocio'), trim(m->>'negocio'), coalesce(nullif(m->>'categoria', ''), 'Beleza'), array[coalesce(nullif(m->>'categoria', ''), 'Beleza')], m->>'uf', m->>'cidade',
      coalesce(nullif(trim(m->>'endereco'), ''), 'Endereço a definir'), 'Conte aqui o que você faz e como atende.', tel,
      trim(coalesce(m->>'maps_link', '')), public._horario_padrao());
  end if;

  -- reservas feitas "sem cadastro" com este telefone passam a aparecer para a pessoa
  update public.reservas set cliente_id = p_id
   where cliente_id is null and avulso_tel is not null and public._digitos(avulso_tel) = public._digitos(tel);
end $$;

create or replace function public.verificar_cadastro(p_email text, p_tel text, p_cpf text)
returns text[]
language plpgsql stable security definer set search_path = public as $$
declare out text[] := '{}'; e text := lower(trim(coalesce(p_email, ''))); t text := public._digitos(p_tel); c text := public._digitos(p_cpf);
begin
  if e <> '' and exists (select 1 from auth.users u where lower(u.email) = e and u.id is distinct from auth.uid()) then
    out := array_append(out, 'Este e-mail já está ligado a outra conta.'::text); end if;
  if t <> '' and exists (select 1 from public.perfis p where p.telefone_digitos = t and p.id is distinct from auth.uid()) then
    out := array_append(out, 'Este telefone já está ligado a outra conta.'::text); end if;
  if c <> '' and exists (select 1 from public.perfis_privados p where p.cpf = c and p.id is distinct from auth.uid()) then
    out := array_append(out, 'Este CPF ou CNPJ já está ligado a outra conta.'::text); end if;
  return out;
end $$;

-- 4. Horários respeitam o intervalo escolhido pelo profissional.
create or replace function public._validar_horario(f public.fornecedores, p_data date, p_hora text, p_dur int, p_ignorar uuid)
returns text
language plpgsql stable security definer set search_path = public as $$
declare
  h jsonb; ini int; fim int; pi int; pf int; t int;
  agora timestamp := public._agora_br();
  hoje date := agora::date;
  agora_min int := extract(hour from agora)::int * 60 + extract(minute from agora)::int;
begin
  if p_hora !~ '^\d{2}:\d{2}$' then return 'Horário inválido.'; end if;
  t := public._min(p_hora);
  if p_data < hoje or (p_data = hoje and t <= agora_min) then return 'Esse horário já passou. Escolha outro.'; end if;
  if p_data > hoje + 366 then return 'Escolha uma data mais próxima.'; end if;
  if p_data = any(f.bloqueios) then return 'O profissional não atende neste dia.'; end if;
  h := f.horarios -> (extract(dow from p_data)::int)::text;
  if h is null or not coalesce((h->>'ativo')::boolean, false) then return 'O profissional não atende neste dia.'; end if;
  ini := public._min(h->>'inicio'); fim := public._min(h->>'fim');
  if t < ini or t + p_dur > fim or (t - ini) % f.intervalo <> 0 then return 'Esse horário está fora do atendimento.'; end if;
  if coalesce(h->>'pausaIni', '') <> '' and coalesce(h->>'pausaFim', '') <> '' then
    pi := public._min(h->>'pausaIni'); pf := public._min(h->>'pausaFim');
    if t < pf and t + p_dur > pi then return 'Esse horário cai na pausa do profissional.'; end if;
  end if;
  if exists (select 1 from public.reservas r
              where r.fornecedor_id = f.id and r.data = p_data and r.id is distinct from p_ignorar
                and public._viva(r)
                and t < public._min(r.hora) + r.duracao and t + p_dur > public._min(r.hora)) then
    return 'Esse horário acabou de ser ocupado. Escolha outro.';
  end if;
  return null;
end $$;

-- 5. Preço a combinar: o horário fica reservado (pendente, sem prazo) até o profissional confirmar.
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
    case when ex > 0 or (s.a_combinar and not dono) then 'pendente' else 'ativa' end, ex, 0,
    case when ex > 0 then now() + make_interval(mins => coalesce(prazo, 30)) end)
  returning * into r;
  return r;
end $$;

create or replace function public.confirmar_pagamento(p_reserva uuid) returns public.reservas
language plpgsql security definer set search_path = public as $$
declare r public.reservas;
begin
  perform public._expirar();
  select * into r from public.reservas where id = p_reserva;
  if r.id is null or not exists (select 1 from public.fornecedores f where f.id = r.fornecedor_id and f.dono_id = auth.uid()) then
    raise exception 'Reserva não encontrada.'; end if;
  if r.status <> 'pendente' then raise exception 'Esta reserva não está aguardando confirmação.'; end if;
  update public.reservas set status = 'ativa', pago = exigido where id = r.id returning * into r;
  return r;
end $$;

create or replace function public.informar_pagamento(p_reserva uuid) returns public.reservas
language plpgsql security definer set search_path = public as $$
declare r public.reservas; sim boolean;
begin
  select (valor::text)::boolean into sim from public.config where chave = 'pagamento_simulado';
  if not coalesce(sim, false) then raise exception 'O pagamento é confirmado automaticamente pelo Pix.'; end if;
  perform public._expirar();
  select * into r from public.reservas where id = p_reserva and cliente_id = auth.uid();
  if r.id is null then raise exception 'Reserva não encontrada.'; end if;
  if r.a_combinar then raise exception 'Este agendamento é confirmado pelo profissional.'; end if;
  if r.status <> 'pendente' then raise exception 'O prazo de pagamento acabou e o horário foi liberado. Agende de novo.'; end if;
  update public.reservas set status = 'ativa', pago = exigido where id = r.id returning * into r;
  return r;
end $$;

-- 6. Quem não entrou na conta não vê telefone, endereço, mapa nem Pix do profissional.
revoke select on public.fornecedores from anon;
grant select (id, dono_id, slug, nome, categoria, categorias, uf, cidade, descricao, foto, capa, horarios, bloqueios,
  pag_modo, pag_percentual, rem_permite, rem_horas, port_cats, intervalo, dur_min, criado_em) on public.fornecedores to anon;
