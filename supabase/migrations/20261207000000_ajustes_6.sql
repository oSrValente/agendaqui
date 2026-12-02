-- Ajustes 6: bloquear horários (além de dias inteiros).

-- cada item: {"data": "2026-12-10", "de": "14:00", "ate": "16:00"}
alter table public.fornecedores add column if not exists bloqueios_h jsonb not null default '[]'::jsonb;
alter table public.fornecedores drop constraint if exists fornecedores_bloqueios_h_lista;
alter table public.fornecedores add constraint fornecedores_bloqueios_h_lista check (jsonb_typeof(bloqueios_h) = 'array');
grant select (bloqueios_h) on public.fornecedores to anon;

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
  if exists (select 1 from jsonb_array_elements(coalesce(f.bloqueios_h, '[]'::jsonb)) b
              where b->>'data' = p_data::text and t < public._min(b->>'ate') and t + p_dur > public._min(b->>'de')) then
    return 'Esse horário foi bloqueado pelo profissional. Escolha outro.';
  end if;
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
