-- =====================================================================
-- Banco do app de agendamento (etapa 1)
-- Tabelas, regras de acesso (RLS), funções de reserva e fotos.
-- O fuso usado para "hoje" e "agora" é America/Sao_Paulo.
-- =====================================================================

create extension if not exists unaccent with schema extensions;

-- ---------- utilidades ----------
create or replace function public._min(t text) returns int
language sql immutable as $$
  select split_part(t, ':', 1)::int * 60 + split_part(t, ':', 2)::int
$$;

create or replace function public._agora_br() returns timestamp
language sql stable as $$ select now() at time zone 'America/Sao_Paulo' $$;

create or replace function public._digitos(t text) returns text
language sql immutable as $$ select regexp_replace(coalesce(t, ''), '\D', '', 'g') $$;

create or replace function public._cpf_valido(c text) returns boolean
language plpgsql immutable as $$
declare s int; d int; n int; i int;
begin
  if c !~ '^\d{11}$' or c ~ '^(\d)\1{10}$' then return false; end if;
  foreach n in array array[9, 10] loop
    s := 0;
    for i in 1..n loop s := s + substr(c, i, 1)::int * (n + 2 - i); end loop;
    d := (s * 10) % 11; if d = 10 then d := 0; end if;
    if d <> substr(c, n + 1, 1)::int then return false; end if;
  end loop;
  return true;
end $$;

-- ---------- tabelas ----------
create table public.perfis (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text not null,
  profissao text not null default '',
  uf text not null,
  cidade text not null,
  telefone text not null,
  telefone_digitos text generated always as (regexp_replace(telefone, '\D', '', 'g')) stored unique,
  email text not null,
  foto text not null default '',
  tema text not null default 'claro' check (tema in ('auto', 'claro', 'escuro')),
  login text not null default 'email',
  criado_em timestamptz not null default now()
);

-- dados sensíveis: só o próprio dono lê
create table public.perfis_privados (
  id uuid primary key references public.perfis(id) on delete cascade,
  cpf text not null unique check (cpf ~ '^\d{11}$'),
  nascimento date
);

create table public.fornecedores (
  id uuid primary key default gen_random_uuid(),
  dono_id uuid not null unique references public.perfis(id) on delete cascade,
  slug text not null unique,
  nome text not null,
  categoria text not null,
  uf text not null,
  cidade text not null,
  endereco text not null default '',
  descricao text not null default '',
  telefone text not null default '',
  foto text not null default '',
  capa text not null default '',
  maps_link text not null default '',
  geo_lat double precision,
  geo_lng double precision,
  -- {"0": {"ativo":false,"inicio":"08:00","fim":"18:00","pausaIni":"","pausaFim":""}, ... "6": {...}}
  horarios jsonb not null,
  bloqueios date[] not null default '{}',
  pag_modo text not null default 'nenhum' check (pag_modo in ('nenhum', 'parcial', 'integral')),
  pag_percentual int not null default 30 check (pag_percentual between 5 and 100),
  pix text not null default '',
  rem_permite boolean not null default true,
  rem_horas int not null default 24 check (rem_horas between 1 and 168),
  port_cats text[] not null default '{}',
  criado_em timestamptz not null default now()
);
create index fornecedores_local on public.fornecedores (uf, cidade);

create table public.servicos (
  id uuid primary key default gen_random_uuid(),
  fornecedor_id uuid not null references public.fornecedores(id) on delete cascade,
  nome text not null check (length(trim(nome)) > 0),
  duracao int not null check (duracao between 5 and 720),
  preco numeric(10, 2) not null default 0 check (preco >= 0),
  ordem int not null default 0
);
create index servicos_fornecedor on public.servicos (fornecedor_id);

create table public.portfolio (
  id uuid primary key default gen_random_uuid(),
  fornecedor_id uuid not null references public.fornecedores(id) on delete cascade,
  url text not null,
  categoria text not null default '',
  ordem int not null default 0,
  criado_em timestamptz not null default now()
);
create index portfolio_fornecedor on public.portfolio (fornecedor_id);

create table public.reservas (
  id uuid primary key default gen_random_uuid(),
  fornecedor_id uuid not null references public.fornecedores(id) on delete cascade,
  cliente_id uuid references public.perfis(id) on delete set null,
  avulso_nome text,
  avulso_tel text,
  servico_id uuid references public.servicos(id) on delete set null,
  servico text not null,
  duracao int not null,
  preco numeric(10, 2) not null,
  data date not null,
  hora text not null check (hora ~ '^\d{2}:\d{2}$'),
  status text not null check (status in ('ativa', 'pendente', 'cancelada', 'expirada')),
  exigido numeric(10, 2) not null default 0,
  pago numeric(10, 2) not null default 0,
  expira_em timestamptz,
  cancelado_por text,
  criado_em timestamptz not null default now(),
  -- preparado para a etapa 2 (Google Agenda)
  gcal_cliente boolean not null default false,
  gcal_fornecedor boolean not null default false
);
create index reservas_fornecedor_data on public.reservas (fornecedor_id, data);
create index reservas_cliente on public.reservas (cliente_id);

-- preparado para a etapa 2: tokens do Google ficam aqui, só o dono lê
create table public.integracoes (
  perfil_id uuid primary key references public.perfis(id) on delete cascade,
  google_agenda_email text,
  google_empresa_conta text,
  atualizado_em timestamptz not null default now()
);

-- configurações gerais do app (lidas por todos)
create table public.config (
  chave text primary key,
  valor jsonb not null
);
insert into public.config (chave, valor) values
  ('pagamento_simulado', 'true'::jsonb),
  ('prazo_pagamento_min', '30'::jsonb);

-- ---------- acesso (RLS) ----------
alter table public.perfis enable row level security;
alter table public.perfis_privados enable row level security;
alter table public.fornecedores enable row level security;
alter table public.servicos enable row level security;
alter table public.portfolio enable row level security;
alter table public.reservas enable row level security;
alter table public.integracoes enable row level security;
alter table public.config enable row level security;

create or replace function public._meu_fornecedor() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.fornecedores where dono_id = auth.uid()
$$;

-- o fornecedor vê o perfil (nome, telefone, foto, cidade) de quem já agendou com ele
create or replace function public._e_meu_cliente(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.reservas r
    where r.cliente_id = p and r.fornecedor_id = public._meu_fornecedor())
$$;

create policy "perfil: ler o próprio" on public.perfis for select using (id = auth.uid());
create policy "perfil: fornecedor lê seus clientes" on public.perfis for select using (public._e_meu_cliente(id));
create policy "perfil: editar o próprio" on public.perfis for update using (id = auth.uid()) with check (id = auth.uid());

create policy "privado: ler o próprio" on public.perfis_privados for select using (id = auth.uid());
create policy "privado: editar o próprio" on public.perfis_privados for update using (id = auth.uid()) with check (id = auth.uid());

create policy "fornecedor: público" on public.fornecedores for select using (true);
create policy "fornecedor: dono edita" on public.fornecedores for update using (dono_id = auth.uid()) with check (dono_id = auth.uid());

create policy "servico: público" on public.servicos for select using (true);
create policy "servico: dono cria" on public.servicos for insert with check (fornecedor_id = public._meu_fornecedor());
create policy "servico: dono edita" on public.servicos for update using (fornecedor_id = public._meu_fornecedor()) with check (fornecedor_id = public._meu_fornecedor());
create policy "servico: dono apaga" on public.servicos for delete using (fornecedor_id = public._meu_fornecedor());

create policy "portfolio: público" on public.portfolio for select using (true);
create policy "portfolio: dono cria" on public.portfolio for insert with check (fornecedor_id = public._meu_fornecedor());
create policy "portfolio: dono edita" on public.portfolio for update using (fornecedor_id = public._meu_fornecedor()) with check (fornecedor_id = public._meu_fornecedor());
create policy "portfolio: dono apaga" on public.portfolio for delete using (fornecedor_id = public._meu_fornecedor());

-- reservas: cliente vê as suas, fornecedor vê as do negócio. Criar e mudar só pelas funções abaixo.
create policy "reserva: cliente lê" on public.reservas for select using (cliente_id = auth.uid());
create policy "reserva: fornecedor lê" on public.reservas for select using (fornecedor_id = public._meu_fornecedor());

create policy "integracoes: dono lê" on public.integracoes for select using (perfil_id = auth.uid());

create policy "config: pública" on public.config for select using (true);

-- o dono não pode trocar o dono nem o endereço da página (slug) por fora
create or replace function public._proteger_fornecedor() returns trigger
language plpgsql as $$
begin
  new.dono_id := old.dono_id;
  new.slug := old.slug;
  new.criado_em := old.criado_em;
  return new;
end $$;
create trigger proteger_fornecedor before update on public.fornecedores
  for each row execute function public._proteger_fornecedor();

create or replace function public._proteger_perfil() returns trigger
language plpgsql as $$
begin
  -- o e-mail muda só pela troca de e-mail do login
  if coalesce(current_setting('app.sincronizar_email', true), '') <> '1' then new.email := old.email; end if;
  new.login := old.login;
  new.criado_em := old.criado_em;
  return new;
end $$;
create trigger proteger_perfil before update on public.perfis
  for each row execute function public._proteger_perfil();

-- ---------- cadastro ----------
create or replace function public._slug(t text) returns text
language plpgsql stable as $$
declare base text; s text; n int := 1;
begin
  base := trim(both '-' from regexp_replace(lower(extensions.unaccent(coalesce(t, ''))), '[^a-z0-9]+', '-', 'g'));
  if base = '' then base := 'negocio'; end if;
  base := left(base, 50);
  s := base;
  while exists (select 1 from public.fornecedores where slug = s) loop
    n := n + 1; s := base || '-' || n;
  end loop;
  return s;
end $$;

create or replace function public._horario_padrao() returns jsonb
language sql immutable as $$
  select jsonb_object_agg(d::text, jsonb_build_object(
    'ativo', d between 1 and 5, 'inicio', '08:00', 'fim', '18:00', 'pausaIni', '12:00', 'pausaFim', '13:00'))
  from generate_series(0, 6) d
$$;

-- Verifica se e-mail, telefone ou CPF já estão em outra conta (antes de criar ou editar).
create or replace function public.verificar_cadastro(p_email text, p_tel text, p_cpf text)
returns text[]
language plpgsql stable security definer set search_path = public as $$
declare out text[] := '{}'; e text := lower(trim(coalesce(p_email, ''))); t text := public._digitos(p_tel); c text := public._digitos(p_cpf);
begin
  if e <> '' and exists (select 1 from auth.users u where lower(u.email) = e and u.id is distinct from auth.uid()) then
    out := out || 'Este e-mail já está ligado a outra conta.'; end if;
  if t <> '' and exists (select 1 from public.perfis p where p.telefone_digitos = t and p.id is distinct from auth.uid()) then
    out := out || 'Este telefone já está ligado a outra conta.'; end if;
  if c <> '' and exists (select 1 from public.perfis_privados p where p.cpf = c and p.id is distinct from auth.uid()) then
    out := out || 'Este CPF já está ligado a outra conta.'; end if;
  return out;
end $$;

-- Cria perfil (e negócio, se for profissional) a partir dos dados do cadastro.
create or replace function public._criar_perfil(p_id uuid, p_email text, p_login text, m jsonb)
returns void
language plpgsql security definer set search_path = public as $$
declare cpf text := public._digitos(m->>'cpf'); tel text := trim(coalesce(m->>'telefone', ''));
begin
  if exists (select 1 from public.perfis where id = p_id) then return; end if;
  if length(trim(coalesce(m->>'nome', ''))) < 3 then raise exception 'Informe o nome completo.'; end if;
  if length(public._digitos(tel)) not between 10 and 11 then raise exception 'Digite o telefone com DDD.'; end if;
  if not public._cpf_valido(cpf) then raise exception 'CPF inválido. Confira os números.'; end if;
  if coalesce(m->>'uf', '') = '' or coalesce(m->>'cidade', '') = '' then raise exception 'Escolha a sua cidade.'; end if;

  insert into public.perfis (id, nome, profissao, uf, cidade, telefone, email, login)
  values (p_id, trim(m->>'nome'), trim(coalesce(m->>'profissao', '')), m->>'uf', m->>'cidade', tel, lower(p_email), coalesce(p_login, 'email'));
  insert into public.perfis_privados (id, cpf, nascimento)
  values (p_id, cpf, nullif(m->>'nascimento', '')::date);

  if m->>'tipo' = 'prof' then
    if length(trim(coalesce(m->>'negocio', ''))) = 0 then raise exception 'Informe o nome do negócio.'; end if;
    insert into public.fornecedores (dono_id, slug, nome, categoria, uf, cidade, endereco, descricao, telefone, maps_link, horarios)
    values (p_id, public._slug(m->>'negocio'), trim(m->>'negocio'), coalesce(nullif(m->>'categoria', ''), 'Beleza'), m->>'uf', m->>'cidade',
      coalesce(nullif(trim(m->>'endereco'), ''), 'Endereço a definir'), 'Conte aqui o que você faz e como atende.', tel,
      trim(coalesce(m->>'maps_link', '')), public._horario_padrao());
  end if;

  -- reservas feitas "sem cadastro" com este telefone passam a aparecer para a pessoa
  update public.reservas set cliente_id = p_id
   where cliente_id is null and avulso_tel is not null and public._digitos(avulso_tel) = public._digitos(tel);
end $$;

create or replace function public._novo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- cadastro por e-mail traz os dados; login social (etapa 2) completa depois em completar_cadastro
  if coalesce(new.raw_user_meta_data->>'cpf', '') <> '' then
    perform public._criar_perfil(new.id, new.email, coalesce(new.raw_app_meta_data->>'provider', 'email'), new.raw_user_meta_data);
  end if;
  return new;
end $$;
create trigger ao_criar_usuario after insert on auth.users
  for each row execute function public._novo_usuario();

create or replace function public._email_mudou() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.email is distinct from old.email then
    perform set_config('app.sincronizar_email', '1', true);
    update public.perfis set email = lower(new.email) where id = new.id;
    perform set_config('app.sincronizar_email', '', true);
  end if;
  return new;
end $$;
create trigger ao_mudar_email after update of email on auth.users
  for each row execute function public._email_mudou();

-- usado depois de entrar com Google/Apple (etapa 2), quando a conta ainda não tem perfil
create or replace function public.completar_cadastro(m jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare u auth.users;
begin
  select * into u from auth.users where id = auth.uid();
  if u.id is null then raise exception 'Entre na sua conta primeiro.'; end if;
  perform public._criar_perfil(u.id, u.email, coalesce(u.raw_app_meta_data->>'provider', 'email'), m);
end $$;

create or replace function public.salvar_privado(p_nascimento date) returns void
language sql security definer set search_path = public as $$
  update public.perfis_privados set nascimento = p_nascimento where id = auth.uid()
$$;

-- ---------- reservas ----------
create or replace function public._expirar() returns void
language sql security definer set search_path = public as $$
  update public.reservas set status = 'expirada'
   where status = 'pendente' and expira_em is not null and expira_em < now()
$$;

create or replace function public._viva(r public.reservas) returns boolean
language sql stable as $$
  select r.status = 'ativa' or (r.status = 'pendente' and (r.expira_em is null or r.expira_em > now()))
$$;

-- Horários ocupados de um ou mais fornecedores (sem dizer de quem são).
create or replace function public.ocupados(p_fornecedores uuid[], p_de date, p_ate date)
returns table (reserva_id uuid, fornecedor_id uuid, data date, hora text, duracao int)
language sql stable security definer set search_path = public as $$
  select r.id, r.fornecedor_id, r.data, r.hora, r.duracao
    from public.reservas r
   where r.fornecedor_id = any(p_fornecedores) and r.data between p_de and p_ate and public._viva(r)
$$;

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
  if t < ini or t + p_dur > fim or (t - ini) % 30 <> 0 then return 'Esse horário está fora do atendimento.'; end if;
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

create or replace function public._exigido(f public.fornecedores, preco numeric) returns numeric
language sql immutable as $$
  select case f.pag_modo when 'integral' then preco
                         when 'parcial' then round(preco * f.pag_percentual / 100.0, 2)
                         else 0 end
$$;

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

  ex := case when dono then 0 else public._exigido(f, s.preco) end;
  select (valor::text)::int into prazo from public.config where chave = 'prazo_pagamento_min';

  insert into public.reservas (fornecedor_id, cliente_id, avulso_nome, avulso_tel, servico_id, servico, duracao, preco, data, hora, status, exigido, pago, expira_em)
  values (f.id, cliente,
    case when cliente is null then trim(p_avulso_nome) end,
    case when cliente is null then nullif(trim(coalesce(p_avulso_tel, '')), '') end,
    s.id, s.nome, s.duracao, s.preco, p_data, p_hora,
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
  update public.reservas set servico_id = s.id, servico = s.nome, duracao = s.duracao, preco = s.preco,
         data = p_data, hora = p_hora,
         exigido = case when status = 'pendente' then public._exigido(f, s.preco) else exigido end
   where id = r.id returning * into r;
  return r;
end $$;

create or replace function public.cancelar_reserva(p_reserva uuid) returns public.reservas
language plpgsql security definer set search_path = public as $$
declare r public.reservas; dono boolean;
begin
  perform public._expirar();
  select * into r from public.reservas where id = p_reserva;
  if r.id is null then raise exception 'Reserva não encontrada.'; end if;
  dono := exists (select 1 from public.fornecedores f where f.id = r.fornecedor_id and f.dono_id = auth.uid());
  if not dono and r.cliente_id is distinct from auth.uid() then raise exception 'Você não pode cancelar esta reserva.'; end if;
  if not public._viva(r) then raise exception 'Esta reserva não está mais ativa.'; end if;
  update public.reservas set status = 'cancelada', cancelado_por = case when dono then 'fornecedor' else 'cliente' end
   where id = r.id returning * into r;
  return r;
end $$;

-- fornecedor confirma um pagamento recebido por fora
create or replace function public.confirmar_pagamento(p_reserva uuid) returns public.reservas
language plpgsql security definer set search_path = public as $$
declare r public.reservas;
begin
  perform public._expirar();
  select * into r from public.reservas where id = p_reserva;
  if r.id is null or not exists (select 1 from public.fornecedores f where f.id = r.fornecedor_id and f.dono_id = auth.uid()) then
    raise exception 'Reserva não encontrada.'; end if;
  if r.status <> 'pendente' then raise exception 'Esta reserva não está aguardando pagamento.'; end if;
  update public.reservas set status = 'ativa', pago = exigido where id = r.id returning * into r;
  return r;
end $$;

-- Etapa 1: o cliente informa que pagou (pagamento simulado).
-- Etapa 2: desligar 'pagamento_simulado' e confirmar pelo aviso automático do Pix.
create or replace function public.informar_pagamento(p_reserva uuid) returns public.reservas
language plpgsql security definer set search_path = public as $$
declare r public.reservas; sim boolean;
begin
  select (valor::text)::boolean into sim from public.config where chave = 'pagamento_simulado';
  if not coalesce(sim, false) then raise exception 'O pagamento é confirmado automaticamente pelo Pix.'; end if;
  perform public._expirar();
  select * into r from public.reservas where id = p_reserva and cliente_id = auth.uid();
  if r.id is null then raise exception 'Reserva não encontrada.'; end if;
  if r.status <> 'pendente' then raise exception 'O prazo de pagamento acabou e o horário foi liberado. Agende de novo.'; end if;
  update public.reservas set status = 'ativa', pago = exigido where id = r.id returning * into r;
  return r;
end $$;

-- ---------- permissões das funções ----------
revoke execute on all functions in schema public from public, anon;
grant execute on function public.ocupados(uuid[], date, date) to anon, authenticated;
grant execute on function public.verificar_cadastro(text, text, text) to anon, authenticated;
grant execute on function public.criar_reserva(uuid, uuid, date, text, uuid, text, text) to authenticated;
grant execute on function public.remarcar_reserva(uuid, uuid, date, text) to authenticated;
grant execute on function public.cancelar_reserva(uuid) to authenticated;
grant execute on function public.confirmar_pagamento(uuid) to authenticated;
grant execute on function public.informar_pagamento(uuid) to authenticated;
grant execute on function public.completar_cadastro(jsonb) to authenticated;
grant execute on function public.salvar_privado(date) to authenticated;
-- usadas dentro das regras de acesso
grant execute on function public._meu_fornecedor() to anon, authenticated;
grant execute on function public._e_meu_cliente(uuid) to anon, authenticated;
grant execute on function public._viva(public.reservas) to anon, authenticated;
grant execute on function public._min(text) to anon, authenticated;

-- ---------- fotos (Storage) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "fotos: leitura pública" on storage.objects for select using (bucket_id = 'fotos');
create policy "fotos: dono envia" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "fotos: dono troca" on storage.objects for update to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "fotos: dono apaga" on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);
