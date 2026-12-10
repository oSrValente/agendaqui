-- Pix de verdade pelo Asaas. Pode rodar com os pagamentos pausados: nada muda no site até religar.
-- O AgendAqui tem uma conta Asaas (CNPJ). Cada profissional ganha uma subconta; a cobrança Pix nasce na conta
-- do AgendAqui e o Asaas divide sozinho (split): a parte do profissional cai na subconta dele.
-- Quem grava aqui é só o servidor do site (chave service_role). O navegador só lê o que é seu.

-- 1) o profissional já tem conta de recebimento? (público: a tela de agendar precisa saber)
alter table public.fornecedores add column if not exists recebe_pix boolean not null default false;

-- o dono pode editar a própria linha de fornecedores, mas não pode ligar o recebe_pix sozinho
create or replace function public._trava_recebe_pix() returns trigger
language plpgsql as $$
begin
  if new.recebe_pix is distinct from old.recebe_pix and coalesce(auth.role(), '') <> 'service_role' then
    new.recebe_pix := old.recebe_pix;
  end if;
  return new;
end $$;
drop trigger if exists trava_recebe_pix on public.fornecedores;
create trigger trava_recebe_pix before update on public.fornecedores for each row execute function public._trava_recebe_pix();

-- 2) subconta do profissional no Asaas
create table if not exists public.recebimentos (
  fornecedor_id uuid primary key references public.fornecedores(id) on delete cascade,
  asaas_conta text not null,
  asaas_wallet text not null,
  email text not null default '',
  criado_em timestamptz not null default now()
);
alter table public.recebimentos enable row level security;
drop policy if exists "recebimento: dono lê" on public.recebimentos;
create policy "recebimento: dono lê" on public.recebimentos for select using (fornecedor_id = public._meu_fornecedor());

-- 3) cada pessoa que paga vira um "cliente" no Asaas (só o servidor lê)
create table if not exists public.asaas_clientes (
  perfil_id uuid primary key references public.perfis(id) on delete cascade,
  asaas_id text not null
);
alter table public.asaas_clientes enable row level security;

-- 4) cobranças Pix
create table if not exists public.cobrancas (
  id text primary key,                         -- id da cobrança no Asaas (pay_...)
  reserva_id uuid not null references public.reservas(id) on delete cascade,
  valor numeric(10, 2) not null,
  copia_cola text not null,
  qr text not null default '',                 -- imagem do QR Code (base64)
  status text not null default 'pendente' check (status in ('pendente', 'paga', 'devolvida', 'cancelada')),
  criado_em timestamptz not null default now(),
  pago_em timestamptz
);
create index if not exists cobrancas_reserva on public.cobrancas (reserva_id);
alter table public.cobrancas enable row level security;
drop policy if exists "cobranca: cliente lê" on public.cobrancas;
create policy "cobranca: cliente lê" on public.cobrancas for select
  using (exists (select 1 from public.reservas r where r.id = reserva_id and r.cliente_id = auth.uid()));
drop policy if exists "cobranca: fornecedor lê" on public.cobrancas;
create policy "cobranca: fornecedor lê" on public.cobrancas for select
  using (exists (select 1 from public.reservas r where r.id = reserva_id and r.fornecedor_id = public._meu_fornecedor()));

-- 5) comissão do AgendAqui em cada Pix (0 = tudo para o profissional, tirando a taxa do Asaas)
insert into public.config (chave, valor) values ('comissao_pct', '0'::jsonb) on conflict (chave) do nothing;

-- 6) quanto pagar antes: nada enquanto os pagamentos estiverem pausados (config pagamentos_ativos).
--    Com o Pix de verdade, só cobra antes quem tem conta de recebimento; os outros recebem no local.
--    O Pix simulado ("Já paguei") deixa de valer.
update public.config set valor = 'false'::jsonb where chave = 'pagamento_simulado';
create or replace function public._exigido(f public.fornecedores, preco numeric) returns numeric
language sql stable security definer set search_path = public as $$
  select case
    when not coalesce((select (valor::text)::boolean from public.config where chave = 'pagamentos_ativos'), true) then 0
    when not f.recebe_pix and not coalesce((select (valor::text)::boolean from public.config where chave = 'pagamento_simulado'), true) then 0
    else case f.pag_modo when 'integral' then preco
                         when 'parcial' then round(preco * f.pag_percentual / 100.0, 2)
                         else 0 end
  end
$$;

-- 7) o Pix caiu: confirma a reserva. Só o servidor chama (depois de conferir no Asaas).
--    Devolve 'ok', 'ja' (já estava paga) ou 'devolver' (horário perdido: o servidor devolve o dinheiro).
create or replace function public.pix_pago(p_cobranca text) returns text
language plpgsql security definer set search_path = public as $$
declare c public.cobrancas; r public.reservas; f public.fornecedores;
begin
  select * into c from public.cobrancas where id = p_cobranca for update;
  if c.id is null then raise exception 'Cobrança não encontrada.'; end if;
  if c.status = 'paga' then return 'ja'; end if;
  if c.status = 'devolvida' then return 'ja'; end if;
  select * into r from public.reservas where id = c.reserva_id;
  perform pg_advisory_xact_lock(hashtextextended(r.fornecedor_id::text, 0));
  perform public._expirar();
  select * into r from public.reservas where id = c.reserva_id;
  select * into f from public.fornecedores where id = r.fornecedor_id;

  if r.status = 'pendente' then
    update public.reservas set status = 'ativa', pago = least(preco, pago + c.valor) where id = r.id;
  elsif r.status = 'expirada' and public._validar_horario(f, r.data, r.hora, r.duracao, r.id) is null then
    -- pagou depois do prazo, mas o horário ainda está livre: confirma mesmo assim
    update public.reservas set status = 'ativa', pago = least(preco, pago + c.valor), expira_em = null where id = r.id;
  elsif r.status = 'ativa' and r.pago < r.exigido then
    update public.reservas set pago = least(preco, pago + c.valor) where id = r.id;
  else
    update public.cobrancas set status = 'devolvida', pago_em = now() where id = c.id;
    return 'devolver';
  end if;
  update public.cobrancas set status = 'paga', pago_em = now() where id = c.id;
  return 'ok';
end $$;
revoke execute on function public.pix_pago(text) from public, anon, authenticated;
grant execute on function public.pix_pago(text) to service_role;

-- 8) "Já paguei" (Pix simulado) não vale para quem já recebe pelo Asaas: quem confirma é o aviso do Asaas
create or replace function public.informar_pagamento(p_reserva uuid) returns public.reservas
language plpgsql security definer set search_path = public as $$
declare r public.reservas; sim boolean;
begin
  select (valor::text)::boolean into sim from public.config where chave = 'pagamento_simulado';
  if not coalesce(sim, false) then raise exception 'O pagamento é confirmado automaticamente pelo Pix.'; end if;
  perform public._expirar();
  select * into r from public.reservas where id = p_reserva and cliente_id = auth.uid();
  if r.id is null then raise exception 'Reserva não encontrada.'; end if;
  if exists (select 1 from public.fornecedores f where f.id = r.fornecedor_id and f.recebe_pix) then
    raise exception 'O pagamento é confirmado automaticamente pelo Pix.'; end if;
  if r.a_combinar or r.dur_a_combinar then raise exception 'Este agendamento é confirmado pelo profissional.'; end if;
  if r.status <> 'pendente' then raise exception 'O prazo de pagamento acabou e o horário foi liberado. Agende de novo.'; end if;
  update public.reservas set status = 'ativa', pago = exigido where id = r.id returning * into r;
  return r;
end $$;
