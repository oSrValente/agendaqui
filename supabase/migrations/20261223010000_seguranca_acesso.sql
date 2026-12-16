-- 16/12/2026 (segurança, itens 4 e 5): quem pode chamar o quê.

-- 1) funções internas: só as funções do próprio banco usam. Ninguém chama direto pelo site.
--    _criar_perfil era a mais grave: qualquer pessoa logada podia criar o perfil de OUTRA conta.
revoke execute on function public._criar_perfil(uuid, text, text, jsonb) from public, anon, authenticated;
revoke execute on function public._exigido(public.fornecedores, numeric) from public, anon, authenticated;
revoke execute on function public._expirar() from public, anon, authenticated;
revoke execute on function public._passo(uuid, integer) from public, anon, authenticated;
revoke execute on function public._somar_servicos(uuid, uuid[]) from public, anon, authenticated;
revoke execute on function public._validar_horario(public.fornecedores, date, text, integer, uuid) from public, anon, authenticated;

-- 2) Adicionar cliente pelo CPF: no máximo 20 tentativas por dia por profissional.
--    CPF sem conta devolve { erro } em vez de dar erro, para a tentativa errada também contar no limite.
create or replace function public.adicionar_cliente_cpf(p_cpf text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare forn uuid := public._meu_fornecedor(); c text := public._digitos(p_cpf); pf public.perfis;
begin
  if forn is null then raise exception 'Só profissionais podem adicionar clientes.'; end if;
  if length(c) not in (11, 14) then raise exception 'Digite o CPF completo, só com números.'; end if;
  perform public._limite('cpf:' || forn, 20, interval '1 day');
  select p.* into pf from public.perfis p join public.perfis_privados pp on pp.id = p.id where pp.cpf = c;
  if pf.id is null then return jsonb_build_object('erro', 'Nenhuma conta encontrada com esse CPF. A pessoa precisa criar a conta no site primeiro.'); end if;
  if pf.id = auth.uid() then return jsonb_build_object('erro', 'Esse CPF é o seu.'); end if;
  insert into public.vinculos (cliente_id, fornecedor_id) values (pf.id, forn) on conflict (cliente_id, fornecedor_id) do nothing;
  delete from public.clientes_removidos where fornecedor_id = forn and chave = 'c:' || pf.id;
  return jsonb_build_object('id', pf.id, 'nome', pf.nome);
end $$;
revoke all on function public.adicionar_cliente_cpf(text) from public, anon;
grant execute on function public.adicionar_cliente_cpf(text) to authenticated;

-- 3) Google Agenda: a chave (cifrada) do Google não sai mais para quem chama pelo site.
create or replace function public.google_dados_reserva(p_reserva uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r public.reservas; f public.fornecedores; cli text; pessoas jsonb;
begin
  select * into r from public.reservas where id = p_reserva;
  if r.id is null then return null; end if;
  select * into f from public.fornecedores where id = r.fornecedor_id;
  if auth.uid() is distinct from r.cliente_id and auth.uid() is distinct from f.dono_id then return null; end if;
  select coalesce(p.nome, r.avulso_nome, 'Cliente') into cli from (select 1) x left join public.perfis p on p.id = r.cliente_id;
  select coalesce(jsonb_agg(jsonb_build_object('perfil_id', g.perfil_id,
           'papel', case when g.perfil_id = f.dono_id then 'profissional' else 'cliente' end, 'evento_id', e.evento_id)), '[]')
    into pessoas
    from public.google_contas g
    left join public.google_eventos e on e.reserva_id = r.id and e.perfil_id = g.perfil_id
   where g.perfil_id in (f.dono_id, r.cliente_id);
  return jsonb_build_object('id', r.id, 'servico', r.servico, 'data', r.data, 'hora', r.hora, 'duracao', r.duracao, 'status', r.status,
    'cliente', cli, 'cliente_tel', coalesce((select telefone from public.perfis where id = r.cliente_id), r.avulso_tel, ''),
    'profissional', f.nome, 'prof_tel', f.telefone,
    'local', concat_ws(', ', nullif(f.endereco, ''), f.cidade || '/' || f.uf), 'pessoas', pessoas);
end $$;

-- só o servidor do site (service_role) lê as chaves
create or replace function public.google_tokens(p_reserva uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(g.perfil_id::text, g.token), '{}'::jsonb)
    from public.reservas r join public.fornecedores f on f.id = r.fornecedor_id
    join public.google_contas g on g.perfil_id in (f.dono_id, r.cliente_id)
   where r.id = p_reserva
$$;
revoke all on function public.google_tokens(uuid) from public, anon, authenticated;
grant execute on function public.google_tokens(uuid) to service_role;

-- 4) Endereço, link do mapa, ponto no mapa e chave Pix dos profissionais:
--    quem está logado não lê mais direto da tabela. Vem por locais_fornecedores, que só entrega
--    ao próprio profissional, a quem tem agendamento com ele, ou (endereço e mapa) quando ele deixa o local visível.
--    (visitante sem conta já não lia essas colunas.) Telefone continua para logados (botão do WhatsApp).
revoke select on public.fornecedores from authenticated;
grant select (id, dono_id, slug, nome, categoria, categorias, uf, cidade, descricao, foto, capa, horarios, bloqueios, bloqueios_h,
  agenda_online, tem_endereco, mostrar_local, mostrar_contato, pag_modo, pag_percentual, recebe_pix, aceita_cartao, repassa_taxas,
  rem_permite, rem_horas, port_cats, nota_media, nota_qtd, intervalo, intervalo_auto, dur_min, criado_em, telefone)
  on public.fornecedores to authenticated;
-- ATENÇÃO: coluna nova em fornecedores precisa entrar num "grant select (...)" para anon/authenticated.

create or replace function public.locais_fornecedores(p_ids uuid[])
returns table (id uuid, endereco text, maps_link text, geo_lat double precision, geo_lng double precision, pix text)
language sql stable security definer set search_path = public as $$
  select f.id,
         case when ve then f.endereco end, case when ve then f.maps_link end,
         case when ve then f.geo_lat end, case when ve then f.geo_lng end,
         case when dono or cli then f.pix end
    from public.fornecedores f
    cross join lateral (select f.dono_id = auth.uid() as dono,
                               exists (select 1 from public.reservas r where r.fornecedor_id = f.id and r.cliente_id = auth.uid()) as cli) x
    cross join lateral (select (x.dono or x.cli or f.mostrar_local is distinct from false) as ve) y
   where auth.uid() is not null and f.id = any (p_ids[1:300])
$$;
revoke all on function public.locais_fornecedores(uuid[]) from public, anon;
grant execute on function public.locais_fornecedores(uuid[]) to authenticated;
