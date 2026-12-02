-- Ajustes 8: o profissional pode tirar um cliente da lista de clientes.
-- Os agendamentos e o histórico continuam como estão. Se a pessoa agendar de novo,
-- o profissional decide se ela volta para a lista.

create table if not exists public.clientes_removidos (
  fornecedor_id uuid not null references public.fornecedores(id) on delete cascade,
  -- "c:<id do cliente>" ou, para quem não tem cadastro, "a:<telefone só com números ou nome>"
  chave text not null,
  nome text not null default '',
  removido_em timestamptz not null default now(),
  voltou boolean not null default false,
  primary key (fornecedor_id, chave)
);
alter table public.clientes_removidos enable row level security;
revoke all on public.clientes_removidos from anon;
grant select, insert, update, delete on public.clientes_removidos to authenticated;

drop policy if exists "removidos: dono" on public.clientes_removidos;
create policy "removidos: dono" on public.clientes_removidos for all
  using (fornecedor_id = public._meu_fornecedor())
  with check (fornecedor_id = public._meu_fornecedor());

-- novo agendamento de quem foi tirado da lista: se foi o próprio profissional que agendou,
-- a pessoa volta para a lista; se foi o cliente, fica marcado para o profissional decidir.
create or replace function public._cliente_voltou() returns trigger
language plpgsql security definer set search_path = public as $$
declare k text; dono uuid;
begin
  if new.cliente_id is not null then k := 'c:' || new.cliente_id;
  else k := 'a:' || coalesce(nullif(regexp_replace(coalesce(new.avulso_tel, ''), '\D', '', 'g'), ''), lower(coalesce(new.avulso_nome, '')));
  end if;
  if not exists (select 1 from public.clientes_removidos where fornecedor_id = new.fornecedor_id and chave = k) then return new; end if;
  select dono_id into dono from public.fornecedores where id = new.fornecedor_id;
  if auth.uid() is not distinct from dono then
    delete from public.clientes_removidos where fornecedor_id = new.fornecedor_id and chave = k;
  else
    update public.clientes_removidos set voltou = true where fornecedor_id = new.fornecedor_id and chave = k;
  end if;
  return new;
end $$;
revoke execute on function public._cliente_voltou() from public, anon, authenticated;

drop trigger if exists cliente_voltou on public.reservas;
create trigger cliente_voltou after insert on public.reservas
  for each row execute function public._cliente_voltou();

-- contas antigas ganharam o texto "Endereço a definir" quando o endereço ficava em branco: limpa
update public.fornecedores set endereco = '' where endereco = 'Endereço a definir';

-- conta nova sem endereço fica com o endereço em branco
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
      trim(coalesce(m->>'endereco', '')), 'Conte aqui o que você faz e como atende.', tel,
      trim(coalesce(m->>'maps_link', '')), public._horario_padrao());
  end if;

  -- reservas feitas "sem cadastro" com este telefone passam a aparecer para a pessoa
  update public.reservas set cliente_id = p_id
   where cliente_id is null and avulso_tel is not null and public._digitos(avulso_tel) = public._digitos(tel);
end $$;
