-- Ajustes 10
-- 1) Os horários da agenda saem no ritmo do serviço mais rápido do profissional
--    (ex.: serviço mais rápido de 20 min → 08:00, 08:20, 08:40…). Sem serviço, vale o intervalo antigo.
create or replace function public._passo(p_fornecedor uuid, p_padrao int) returns int
language sql stable security definer set search_path = public as $$
  select greatest(5, coalesce((select min(duracao) from public.servicos where fornecedor_id = p_fornecedor), p_padrao, 30))
$$;
revoke execute on function public._passo(uuid, int) from public, anon;

create or replace function public._validar_horario(f public.fornecedores, p_data date, p_hora text, p_dur int, p_ignorar uuid)
returns text
language plpgsql stable security definer set search_path = public as $$
declare
  h jsonb; ini int; fim int; pi int; pf int; t int;
  passo int := public._passo(f.id, f.intervalo);
  agora timestamp := public._agora_br();
  hoje date := agora::date;
  agora_min int := extract(hour from agora)::int * 60 + extract(minute from agora)::int;
begin
  if p_hora !~ '^\d{2}:\d{2}$' then return 'Horário inválido.'; end if;
  t := public._min(p_hora);
  if p_data < hoje or (p_data = hoje and t <= agora_min) then return 'Esse horário já passou. Escolha outro.'; end if;
  if p_data > hoje + 366 then return 'Escolha uma data mais próxima.'; end if;
  if p_data = any(f.bloqueios) then return 'O profissional não atende neste dia.'; end if;
  if exists (select 1 from jsonb_array_elements(coalesce(f.bloqueios_h, '[]'::jsonb)) b
              where b->>'data' = p_data::text and t < public._min(b->>'ate') and t + p_dur > public._min(b->>'de')) then
    return 'Esse horário foi bloqueado pelo profissional. Escolha outro.';
  end if;
  h := f.horarios -> (extract(dow from p_data)::int)::text;
  if h is null or not coalesce((h->>'ativo')::boolean, false) then return 'O profissional não atende neste dia.'; end if;
  ini := public._min(h->>'inicio'); fim := public._min(h->>'fim');
  if t < ini or t + p_dur > fim or (t - ini) % passo <> 0 then return 'Esse horário está fora do atendimento.'; end if;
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

-- 2) o profissional adiciona à lista um cliente que já tem conta, pelo CPF
create or replace function public.adicionar_cliente_cpf(p_cpf text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare forn uuid := public._meu_fornecedor(); c text := public._digitos(p_cpf); pf public.perfis;
begin
  if forn is null then raise exception 'Só profissionais podem adicionar clientes.'; end if;
  if length(c) not in (11, 14) then raise exception 'Digite o CPF completo, só com números.'; end if;
  select p.* into pf from public.perfis p join public.perfis_privados pp on pp.id = p.id where pp.cpf = c;
  if pf.id is null then raise exception 'Nenhuma conta encontrada com esse CPF. A pessoa precisa criar a conta no site primeiro.'; end if;
  if pf.id = auth.uid() then raise exception 'Esse CPF é o seu.'; end if;
  insert into public.vinculos (cliente_id, fornecedor_id) values (pf.id, forn) on conflict (cliente_id, fornecedor_id) do nothing;
  delete from public.clientes_removidos where fornecedor_id = forn and chave = 'c:' || pf.id;
  return jsonb_build_object('id', pf.id, 'nome', pf.nome);
end $$;
revoke execute on function public.adicionar_cliente_cpf(text) from public, anon;
grant execute on function public.adicionar_cliente_cpf(text) to authenticated;
